import express from 'express';
import { z } from 'zod';
import { query, pool } from '../db.js';
import { authenticateToken, requireAuth } from '../middleware/auth.js';
import { sendEmail } from '../utils/email.js';
import logger from '../utils/logger.js';

const router = express.Router();
router.use(authenticateToken);

export const ORDER_STATUSES = ['pending', 'processing', 'shipped', 'delivered', 'cancelled'];
export const ALLOWED_STATUS_TRANSITIONS = {
  pending: ['pending', 'processing', 'cancelled'],
  processing: ['processing', 'shipped', 'cancelled'],
  shipped: ['shipped', 'delivered'],
  delivered: ['delivered'],
  cancelled: ['cancelled'],
};
export const ALLOWED_PAYMENT_STATUSES = ['pending', 'paid', 'failed', 'refunded'];

// Free shipping threshold (must match the frontend Cart logic).
const FREE_SHIPPING_THRESHOLD = 999;
const STANDARD_SHIPPING = 49;

class BusinessError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

const orderItemInputSchema = z.object({
  id: z.union([z.number(), z.string()]).optional(),
  product_id: z.union([z.number(), z.string()]),
  name: z.string().max(255).optional(),
  qty: z.coerce.number().int().min(1).max(100000),
  customization: z.any().nullable().optional(),
});

const createOrderSchema = z.object({
  customer_name: z.string().trim().min(1, 'Customer name is required').max(255),
  email: z.string().trim().email('Valid email is required').max(255),
  phone: z.string().trim().max(50).optional().default(''),
  address: z.string().trim().max(500).optional().default(''),
  city: z.string().trim().max(100).optional().default(''),
  pincode: z.string().trim().max(20).optional().default(''),
  state: z.string().trim().max(100).optional().default(''),
  items: z.array(orderItemInputSchema).min(1, 'Order must contain at least one item'),
  order_type: z.enum(['retail', 'wholesale']).optional().default('retail'),
  payment_method: z.string().optional().default('cod'),
  payment_status: z.string().optional().default('pending'),
  coupon_code: z.string().trim().max(50).nullable().optional(),
});

const updateOrderSchema = z.object({
  status: z.string().optional(),
  tracking_number: z.string().trim().max(100).optional(),
  payment_status: z.string().optional(),
  payment_reason: z.string().trim().max(255).optional(),
});

function normalizeRoleLocal(role) {
  if (role === 'user' || !role) return 'retail';
  if (role === 'b2b') return 'wholesale';
  return role;
}

function formatOrder(row) {
  if (!row) return null;
  let items = row.items || [];
  if (typeof items === 'string') {
    try {
      items = JSON.parse(items);
    } catch {
      logger.warn('Order has malformed items JSON:', { order_id: row.id });
      items = [];
    }
  }
  return {
    ...row,
    subtotal: Number(row.subtotal),
    shipping: Number(row.shipping),
    total: Number(row.total),
    discount: Number(row.discount || 0),
    items,
    created_date: row.created_at || new Date().toISOString(),
  };
}

async function sendOrderConfirmationEmail(order) {
  const itemsHtml = order.items
    .map((item) => `<li>${item.qty} × ${item.name} @ ₹${item.price.toLocaleString('en-IN')}</li>`)
    .join('');
  const message = `Thank you for your order, ${order.customer_name}! Your order #${order.id} has been received. Total: ₹${order.total.toLocaleString('en-IN')}.`;
  try {
    await sendEmail({
      to: order.email,
      subject: `Your Swipe Order #${order.id}`,
      text: `${message}\n\nItems:\n${order.items.map((item) => `- ${item.qty} x ${item.name} @ ₹${item.price}`).join('\n')}`,
      html: `<p>${message}</p><p><strong>Order details</strong></p><ul>${itemsHtml}</ul><p>Total: ₹${order.total.toLocaleString('en-IN')}</p>`,
    });
  } catch (error) {
    logger.warn('Order confirmation email not sent:', { error: error.message || error });
  }
}

// GET /api/orders?sort=&limit=&page=
router.get('/', requireAuth, async (req, res) => {
  try {
    const { sort, limit: queryLimit, page: queryPage } = req.query;
    const limit = Math.min(200, Math.max(1, parseInt(String(queryLimit || '200'), 10) || 200));
    const page = Math.max(1, parseInt(String(queryPage || '1'), 10) || 1);
    const offset = (page - 1) * limit;

    let orderBy = 'created_at DESC';
    if (sort) {
      const s = String(sort);
      const desc = s.startsWith('-');
      const field = desc ? s.slice(1) : s;
      const allowed = ['created_date', 'created_at', 'total', 'status'];
      if (allowed.includes(field)) {
        const col = field === 'created_date' ? 'created_at' : field;
        orderBy = `${col} ${desc ? 'DESC' : 'ASC'}`;
      }
    }

    const role = normalizeRoleLocal(req.user.role);
    const isAdmin = role === 'admin' || role === 'super_admin';
    const whereSql = isAdmin
      ? ''
      : ' WHERE user_id = $1 OR LOWER(email) = LOWER($2)';
    const whereParams = isAdmin ? [] : [req.user.id, req.user.email || ''];

    const countSql = `SELECT COUNT(*)::int AS count FROM orders${whereSql}`;
    const countResult = await query(countSql, [...whereParams]);
    const total = countResult.rows[0]?.count || 0;

    const sql = `SELECT * FROM orders${whereSql} ORDER BY ${orderBy} LIMIT $${whereParams.length + 1} OFFSET $${whereParams.length + 2}`;
    const result = await query(sql, [...whereParams, limit, offset]);

    const totalPages = Math.ceil(total / limit);
    return res.json({
      orders: result.rows.map(formatOrder),
      pagination: { page, limit, total, totalPages, hasNext: page < totalPages, hasPrev: page > 1 },
    });
  } catch (error) {
    logger.error('Fetch orders error:', { error: error.message, stack: error.stack });
    res.status(500).json({ message: 'Failed to fetch orders' });
  }
});

// POST /api/orders — create an order. Totals are recomputed server-side from
// the DB product prices so a client cannot tamper with prices or discounts.
router.post('/', requireAuth, async (req, res) => {
  const client = await pool.connect();
  try {
    if (
      req.body?.payment_status === 'paid' ||
      req.body?.payment_method === 'razorpay' ||
      req.body?.payment_method === 'stripe'
    ) {
      return res.status(400).json({ message: 'Online payments are currently disabled. Only Cash on Delivery is accepted.' });
    }

    let parsed;
    try {
      parsed = createOrderSchema.parse(req.body);
    } catch (zodErr) {
      if (zodErr instanceof z.ZodError) {
        return res.status(400).json({
          message: zodErr.errors[0]?.message || 'Invalid order details',
          errors: zodErr.errors,
        });
      }
      throw zodErr;
    }

    const {
      customer_name,
      email,
      phone,
      address,
      city,
      pincode,
      state,
      items,
      order_type,
      coupon_code,
    } = parsed;

    await client.query('BEGIN');

    try {
      // Determine authoritative pricing mode from user's DB role
      let userRole = normalizeRoleLocal(req.user.role);
      if (req.user?.id) {
        const userRoleRes = await client.query('SELECT role FROM users WHERE id = $1', [req.user.id]);
        if (userRoleRes?.rows?.[0]?.role) {
          userRole = normalizeRoleLocal(userRoleRes.rows[0].role);
        }
      }
      const userIsAdmin = userRole === 'admin' || userRole === 'super_admin';
      const isWholesale = userIsAdmin
        ? String(order_type || 'retail').toLowerCase() === 'wholesale'
        : userRole === 'wholesale';
      const effectiveOrderType = isWholesale ? 'wholesale' : 'retail';

      // 1) Recompute totals from DB product prices.
      let subtotal = 0;
      const enrichedItems = [];
      for (const item of items) {
        const productResult = await client.query(
          'SELECT id, name, price, wholesale_price, audience, bulk_min_qty, customization_price, stock FROM products WHERE id = $1 FOR UPDATE',
          [item.product_id]
        );
        if (productResult.rows.length === 0) {
          throw new BusinessError(`Product ${item.product_id} not found`);
        }
        const product = productResult.rows[0];
        const audience = product.audience || 'both';
        if (!userIsAdmin) {
          if (isWholesale && audience === 'retail') {
            throw new BusinessError(`Product ${product.name} is not available for wholesale orders`);
          }
          if (!isWholesale && audience === 'wholesale') {
            throw new BusinessError(`Product ${product.name} is only available for wholesale accounts`);
          }
        }
        const qty = Math.max(1, parseInt(String(item.qty), 10) || 1);
        const moq = Math.max(1, Number(product.bulk_min_qty) || 1);
        if (isWholesale && qty < moq) {
          throw new BusinessError(`Minimum wholesale quantity for ${product.name} is ${moq} units`);
        }
        if (product.stock < qty) {
          throw new BusinessError(`Insufficient stock for product ${product.name}. Available: ${product.stock}, Requested: ${qty}`);
        }

        const basePrice = isWholesale
          ? (product.wholesale_price != null ? Number(product.wholesale_price) : Number(product.price))
          : Number(product.price);
        const customizationPrice = item.customization ? Number(product.customization_price || 0) : 0;
        const unitPrice = basePrice + customizationPrice;
        subtotal += unitPrice * qty;

        enrichedItems.push({
          id: product.id,
          name: item.name || product.name,
          qty,
          price: unitPrice,
          product_id: product.id,
          customization: item.customization || null,
        });

        await client.query(
          'UPDATE products SET stock = stock - $1 WHERE id = $2',
          [qty, product.id]
        );
      }

      // 2) Compute discount from the coupon (server-side, against DB).
      let discount = 0;
      if (coupon_code) {
        const couponResult = await client.query(
          `SELECT * FROM coupons
           WHERE LOWER(code) = LOWER($1) AND is_active = true
             AND (valid_from IS NULL OR valid_from <= CURRENT_TIMESTAMP)
             AND (valid_until IS NULL OR valid_until >= CURRENT_TIMESTAMP)
             AND (max_uses IS NULL OR current_uses < max_uses)
           FOR UPDATE`,
          [coupon_code]
        );
        const coupon = couponResult.rows[0];
        if (!coupon) {
          throw new BusinessError('Coupon is invalid or expired');
        }
        if (coupon.applicable_to !== 'all' && coupon.applicable_to !== effectiveOrderType) {
          throw new BusinessError(`Coupon not applicable to ${effectiveOrderType} orders`);
        }
        if (coupon.min_order_value && subtotal < Number(coupon.min_order_value)) {
          throw new BusinessError(`Minimum order value of ₹${coupon.min_order_value} required`);
        }
        discount = coupon.discount_type === 'percentage'
          ? Math.floor((subtotal * Number(coupon.discount_value)) / 100)
          : Math.min(Number(coupon.discount_value), subtotal);

        await client.query(
          'UPDATE coupons SET current_uses = current_uses + 1 WHERE id = $1',
          [coupon.id]
        );
      }

      // 3) Compute shipping (must match the frontend Cart logic).
      const shipping = subtotal >= FREE_SHIPPING_THRESHOLD || subtotal === 0 ? 0 : STANDARD_SHIPPING;
      const total = Math.max(0, subtotal - discount + shipping);

      // 4) Insert order.
      const orderResult = await client.query(
        `INSERT INTO orders (
          customer_name, email, phone, address, city, pincode, state, items,
          subtotal, shipping, total, discount, order_type, status, user_id,
          payment_method, payment_status, coupon_code, payment_id, razorpay_order_id, razorpay_signature
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8,
          $9, $10, $11, $12, $13, $14, $15,
          $16, $17, $18, $19, $20, $21
        ) RETURNING *`,
        [
          customer_name,
          email,
          phone || '',
          address || '',
          city || '',
          pincode || '',
          state || '',
          JSON.stringify(enrichedItems),
          subtotal,
          shipping,
          total,
          discount,
          effectiveOrderType,
          'pending',
          req.user.id,
          'cod',
          'pending',
          coupon_code || null,
          null,
          null,
          null,
        ]
      );

      await client.query('COMMIT');

      const newOrder = formatOrder(orderResult.rows[0]);
      sendOrderConfirmationEmail(newOrder);
      return res.status(201).json(newOrder);
    } catch (error) {
      await client.query('ROLLBACK');
      logger.error('Order creation error (transaction rolled back):', { error: error.message });
      if (error instanceof BusinessError) {
        return res.status(error.statusCode).json({ message: error.message });
      }
      return res.status(500).json({ message: 'Failed to place order' });
    }
  } catch (error) {
    logger.error('Create order error:', { error: error.message, stack: error.stack });
    res.status(500).json({ message: 'Failed to place order' });
  } finally {
    client.release();
  }
});

// PUT /api/orders/:id — Update order status / payment_status (admin/super_admin) or cancel before shipping (owner).
// - Enforces explicit state transitions: pending -> processing -> shipped -> delivered; cancellation only before shipping.
// - Only super_admin can revert an accepted ('paid') payment or mark a payment as 'refunded'.
// - Restores product stock when transitioning to 'cancelled'.
router.put('/:id', requireAuth, async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const rawPaymentStatus = req.body?.payment_status;

    if (rawPaymentStatus !== undefined && !ALLOWED_PAYMENT_STATUSES.includes(rawPaymentStatus)) {
      return res.status(400).json({ message: 'Invalid payment status' });
    }

    let parsed;
    try {
      parsed = updateOrderSchema.parse(req.body || {});
    } catch (zodErr) {
      if (zodErr instanceof z.ZodError) {
        return res.status(400).json({ message: zodErr.errors[0]?.message || 'Invalid update payload' });
      }
      throw zodErr;
    }

    const { status, tracking_number, payment_status, payment_reason } = parsed;

    if (status !== undefined && !ORDER_STATUSES.includes(status)) {
      return res.status(400).json({ message: 'Invalid order status' });
    }

    const orderResult = await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [id]);
    if (orderResult.rows.length === 0) {
      return res.status(404).json({ message: 'Order not found' });
    }

    const order = orderResult.rows[0];
    const actorRole = normalizeRoleLocal(req.user.role);
    const isAdmin = actorRole === 'admin' || actorRole === 'super_admin';
    const isSuperAdmin = actorRole === 'super_admin';

    // Authorization check
    if (!isAdmin) {
      if (order.user_id !== req.user.id) {
        return res.status(403).json({ message: 'You can only update your own orders' });
      }

      if (payment_status !== undefined || tracking_number !== undefined) {
        return res.status(403).json({ message: 'Only admins can update payment status or tracking' });
      }

      if (status && status !== 'cancelled') {
        return res.status(403).json({ message: 'Users can only cancel orders' });
      }

      if (status === 'cancelled' && !['pending', 'processing'].includes(order.status)) {
        return res.status(400).json({ message: 'Orders can only be cancelled before shipping' });
      }
    }

    // Explicit order status transition rules
    if (status !== undefined) {
      const currentStatus = order.status || 'pending';
      const allowedNext = ALLOWED_STATUS_TRANSITIONS[currentStatus] || [];
      if (!allowedNext.includes(status)) {
        return res.status(400).json({
          message: `Cannot change order status from '${currentStatus}' to '${status}'`,
        });
      }
    }

    // Payment status transition & Super Admin governance rules
    const isRevertingOrRefundingPaid =
      order.payment_status === 'paid' &&
      payment_status !== undefined &&
      payment_status !== 'paid';

    if (payment_status !== undefined) {
      if (order.status === 'cancelled' && payment_status === 'paid') {
        return res.status(400).json({ message: 'Cannot mark a cancelled order as paid' });
      }
      if (order.payment_status === 'refunded' && payment_status !== 'refunded') {
        return res.status(400).json({ message: 'Refunded payments cannot be reopened' });
      }
      if (isRevertingOrRefundingPaid) {
        if (!isSuperAdmin) {
          return res.status(403).json({
            message: 'Only Super Admin can revert or refund an accepted payment',
          });
        }
        if (!['pending', 'refunded'].includes(payment_status)) {
          return res.status(400).json({
            message: 'Accepted payments can only be reverted to pending or marked as refunded',
          });
        }
      }
    }

    await client.query('BEGIN');

    try {
      // Restore stock if the order is transitioning to 'cancelled' and wasn't already cancelled.
      if (status === 'cancelled' && order.status !== 'cancelled') {
        let items = order.items;
        if (typeof items === 'string') {
          try {
            items = JSON.parse(items);
          } catch {
            items = [];
          }
        }
        for (const item of items || []) {
          if (item && item.product_id) {
            await client.query(
              'UPDATE products SET stock = stock + $1 WHERE id = $2',
              [Math.max(1, parseInt(item.qty, 10) || 1), item.product_id]
            );
          }
        }
      }

      let sql = 'UPDATE orders SET updated_at = CURRENT_TIMESTAMP';
      const params = [];

      if (status !== undefined) {
        params.push(status);
        sql += `, status = $${params.length}`;
      }
      if (isAdmin && tracking_number !== undefined) {
        params.push(tracking_number);
        sql += `, tracking_number = $${params.length}`;
      }
      if (isAdmin && payment_status !== undefined) {
        params.push(payment_status);
        sql += `, payment_status = $${params.length}`;
      }

      params.push(id);
      sql += ` WHERE id = $${params.length} RETURNING *`;

      const result = await client.query(sql, params);

      if (isRevertingOrRefundingPaid) {
        await client.query(
          `INSERT INTO audit_logs (actor_id, target_user_id, actor_email, target_email, action, old_role, new_role, reason)
           VALUES ($1, $2, $3, $4, 'payment_status_change', $5, $6, $7)`,
          [
            req.user.id,
            order.user_id || null,
            req.user.email || null,
            order.email || null,
            order.payment_status,
            payment_status,
            payment_reason || `Order #${order.id} payment status changed from ${order.payment_status} to ${payment_status}`,
          ]
        );
      }

      await client.query('COMMIT');
      return res.json(formatOrder(result.rows[0]));
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }
  } catch (error) {
    logger.error('Update order error:', { error: error.message, stack: error.stack });
    res.status(500).json({ message: 'Failed to update order' });
  } finally {
    client.release();
  }
});

export default router;
