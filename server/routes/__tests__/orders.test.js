import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockClient = {
  query: vi.fn(),
  release: vi.fn(),
};

vi.mock('../../db.js', () => ({
  query: vi.fn(),
  pool: {
    connect: vi.fn(async () => mockClient),
    on: vi.fn(),
  },
}));

vi.mock('../../middleware/auth.js', () => ({
  authenticateToken: (_req, _res, next) => next(),
  requireAuth: (_req, _res, next) => next(),
  requireAdmin: (_req, _res, next) => next(),
}));

vi.mock('../../utils/email.js', () => ({
  sendEmail: vi.fn(async () => { }),
}));

vi.mock('../../utils/logger.js', () => ({
  default: { info: vi.fn(), error: vi.fn(), warn: vi.fn() },
}));

import ordersRouter from '../orders.js';

function getRouteHandler(method, path) {
  const layer = ordersRouter.stack.find(
    (l) => l.route && l.route.path === path && l.route.methods[method]
  );
  if (!layer) throw new Error(`Route ${method.toUpperCase()} ${path} not found`);
  return layer.route.stack[layer.route.stack.length - 1].handle;
}

function createMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
  };
  return res;
}

describe('orders routes (COD & admin payment acceptance)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects online paid order creation while Razorpay is disabled', async () => {
    const handler = getRouteHandler('post', '/');
    const req = {
      user: { id: 1, role: 'user' },
      body: {
        customer_name: 'Test User',
        email: 'test@example.com',
        items: [{ product_id: 1, qty: 1 }],
        payment_method: 'razorpay',
        payment_status: 'paid',
      },
    };
    const res = createMockRes();

    await handler(req, res);

    expect(res.statusCode).toBe(400);
    expect(res.body.message).toMatch(/Online payments are currently disabled/i);
    expect(mockClient.release).toHaveBeenCalled();
  });

  it('applies free standard shipping when the subtotal is exactly ₹999', async () => {
    const handler = getRouteHandler('post', '/');
    const insertedOrder = {
      id: 43,
      customer_name: 'Test User',
      email: 'test@example.com',
      items: JSON.stringify([{ id: 1, product_id: 1, name: 'Notebook', qty: 1, price: 999 }]),
      subtotal: '999',
      shipping: '0',
      total: '999',
      discount: '0',
      order_type: 'retail',
      status: 'pending',
      payment_method: 'cod',
      payment_status: 'pending',
    };

    mockClient.query
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({ rows: [{ role: 'retail' }] }) // User role
      .mockResolvedValueOnce({
        rows: [{
          id: 1,
          name: 'Notebook',
          price: '999',
          wholesale_price: null,
          audience: 'both',
          bulk_min_qty: 1,
          customization_price: 0,
          stock: 5,
        }],
      }) // Product
      .mockResolvedValueOnce({}) // Deduct stock
      .mockResolvedValueOnce({ rows: [insertedOrder] }) // Insert order
      .mockResolvedValueOnce({}); // COMMIT

    const req = {
      user: { id: 7, role: 'retail' },
      body: {
        customer_name: 'Test User',
        email: 'test@example.com',
        items: [{ product_id: 1, qty: 1 }],
      },
    };
    const res = createMockRes();

    await handler(req, res);

    const insertCall = mockClient.query.mock.calls.find(([sql]) => String(sql).includes('INSERT INTO orders'));
    expect(res.statusCode).toBe(201);
    expect(insertCall[1][9]).toBe(0);
    expect(res.body.shipping).toBe(0);
    expect(mockClient.release).toHaveBeenCalled();
  });

  it('allows admin to mark an order payment_status as paid', async () => {
    const handler = getRouteHandler('put', '/:id');
    const existingOrder = {
      id: 42,
      user_id: 7,
      status: 'pending',
      payment_method: 'cod',
      payment_status: 'pending',
      subtotal: '699',
      shipping: '49',
      total: '748',
      discount: '0',
      items: [],
    };
    const updatedOrder = { ...existingOrder, payment_status: 'paid' };

    mockClient.query
      .mockResolvedValueOnce({ rows: [existingOrder] }) // SELECT FOR UPDATE
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({ rows: [updatedOrder] }) // UPDATE RETURNING *
      .mockResolvedValueOnce({}); // COMMIT

    const req = {
      params: { id: '42' },
      user: { id: 1, role: 'admin' },
      body: { payment_status: 'paid' },
    };
    const res = createMockRes();

    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.payment_status).toBe('paid');
    const updateCall = mockClient.query.mock.calls.find(([sql]) => String(sql).startsWith('UPDATE orders SET'));
    expect(updateCall).toBeTruthy();
    expect(updateCall[0]).toContain('payment_status = $1');
    expect(updateCall[1]).toEqual(['paid', '42']);
    expect(mockClient.release).toHaveBeenCalled();
  });

  it('prevents non-admin users from marking payment_status as paid', async () => {
    const handler = getRouteHandler('put', '/:id');
    mockClient.query.mockResolvedValueOnce({
      rows: [{ id: 42, user_id: 7, status: 'pending', payment_status: 'pending' }],
    });

    const req = {
      params: { id: '42' },
      user: { id: 7, role: 'user' },
      body: { payment_status: 'paid' },
    };
    const res = createMockRes();

    await handler(req, res);

    expect(res.statusCode).toBe(403);
    expect(mockClient.release).toHaveBeenCalled();
  });

  it('rejects invalid payment_status values', async () => {
    const handler = getRouteHandler('put', '/:id');
    const req = {
      params: { id: '42' },
      user: { id: 1, role: 'admin' },
      body: { payment_status: 'bogus' },
    };
    const res = createMockRes();

    await handler(req, res);

    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('Invalid payment status');
    expect(mockClient.release).toHaveBeenCalled();
  });

  it('rolls back order creation when product stock is insufficient', async () => {
    const handler = getRouteHandler('post', '/');
    mockClient.query
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({ rows: [{ role: 'retail' }] }) // User role
      .mockResolvedValueOnce({
        rows: [{
          id: 5,
          name: 'Fountain Pen',
          price: '1200',
          wholesale_price: null,
          audience: 'both',
          bulk_min_qty: 1,
          customization_price: 0,
          stock: 2,
        }],
      })
      .mockResolvedValueOnce({}); // ROLLBACK

    const req = {
      user: { id: 7, role: 'retail' },
      body: {
        customer_name: 'Test User',
        email: 'test@example.com',
        items: [{ product_id: 5, qty: 4 }],
      },
    };
    const res = createMockRes();

    await handler(req, res);

    expect(res.statusCode).toBe(400);
    expect(res.body.message).toMatch(/Insufficient stock/i);
    expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    expect(mockClient.release).toHaveBeenCalled();
  });

  it('enforces wholesale minimum order quantity (MOQ) and rolls back when unmet', async () => {
    const handler = getRouteHandler('post', '/');
    mockClient.query
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({ rows: [{ role: 'wholesale' }] })
      .mockResolvedValueOnce({
        rows: [{
          id: 9,
          name: 'Corporate Gift Box',
          price: '1500',
          wholesale_price: '950',
          audience: 'both',
          bulk_min_qty: 10,
          customization_price: 0,
          stock: 50,
        }],
      })
      .mockResolvedValueOnce({}); // ROLLBACK

    const req = {
      user: { id: 8, role: 'wholesale' },
      body: {
        customer_name: 'Acme Buyer',
        email: 'buyer@acme.com',
        order_type: 'wholesale',
        items: [{ product_id: 9, qty: 5 }],
      },
    };
    const res = createMockRes();

    await handler(req, res);

    expect(res.statusCode).toBe(400);
    expect(res.body.message).toMatch(/Minimum wholesale quantity/i);
    expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
  });

  it('applies valid coupon discount and increments usage inside transaction', async () => {
    const handler = getRouteHandler('post', '/');
    const insertedOrder = {
      id: 99,
      customer_name: 'Coupon Buyer',
      email: 'coupon@example.com',
      items: JSON.stringify([{ id: 1, product_id: 1, name: 'Journal', qty: 2, price: 600 }]),
      subtotal: '1200',
      shipping: '0',
      total: '960',
      discount: '240',
      order_type: 'retail',
      status: 'pending',
      payment_method: 'cod',
      payment_status: 'pending',
      coupon_code: 'SAVE20',
    };

    mockClient.query
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({ rows: [{ role: 'retail' }] })
      .mockResolvedValueOnce({
        rows: [{
          id: 1,
          name: 'Journal',
          price: '600',
          wholesale_price: null,
          audience: 'both',
          bulk_min_qty: 1,
          customization_price: 0,
          stock: 15,
        }],
      })
      .mockResolvedValueOnce({}) // Deduct stock
      .mockResolvedValueOnce({
        rows: [{
          id: 3,
          code: 'SAVE20',
          discount_type: 'percentage',
          discount_value: '20',
          applicable_to: 'all',
          min_order_value: '500',
        }],
      }) // SELECT coupon FOR UPDATE
      .mockResolvedValueOnce({}) // Increment current_uses
      .mockResolvedValueOnce({ rows: [insertedOrder] }) // Insert order
      .mockResolvedValueOnce({}); // COMMIT

    const req = {
      user: { id: 7, role: 'retail' },
      body: {
        customer_name: 'Coupon Buyer',
        email: 'coupon@example.com',
        coupon_code: 'SAVE20',
        items: [{ product_id: 1, qty: 2 }],
      },
    };
    const res = createMockRes();

    await handler(req, res);

    expect(res.statusCode).toBe(201);
    const insertCall = mockClient.query.mock.calls.find(([sql]) => String(sql).includes('INSERT INTO orders'));
    expect(insertCall[1][10]).toBe(960);
    expect(insertCall[1][11]).toBe(240);
  });

  it('rolls back order when coupon usage limit/validity fails', async () => {
    const handler = getRouteHandler('post', '/');
    mockClient.query
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({ rows: [{ role: 'retail' }] })
      .mockResolvedValueOnce({
        rows: [{
          id: 1,
          name: 'Journal',
          price: '600',
          wholesale_price: null,
          audience: 'both',
          bulk_min_qty: 1,
          customization_price: 0,
          stock: 15,
        }],
      })
      .mockResolvedValueOnce({}) // Deduct stock
      .mockResolvedValueOnce({ rows: [] }) // Expired/exhausted coupon
      .mockResolvedValueOnce({}); // ROLLBACK

    const req = {
      user: { id: 7, role: 'retail' },
      body: {
        customer_name: 'Late Buyer',
        email: 'late@example.com',
        coupon_code: 'EXPIRED',
        items: [{ product_id: 1, qty: 1 }],
      },
    };
    const res = createMockRes();

    await handler(req, res);

    expect(res.statusCode).toBe(400);
    expect(res.body.message).toMatch(/invalid or expired/i);
    expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
  });

  it('restores stock when cancelling a pending order and rejects invalid transitions', async () => {
    const handler = getRouteHandler('put', '/:id');

    // Invalid transition: shipped -> cancelled
    mockClient.query.mockResolvedValueOnce({
      rows: [{ id: 50, user_id: 7, status: 'shipped', payment_status: 'pending', items: [] }],
    });
    const badRes = createMockRes();
    await handler({ params: { id: '50' }, user: { id: 1, role: 'admin' }, body: { status: 'cancelled' } }, badRes);
    expect(badRes.statusCode).toBe(400);
    expect(badRes.body.message).toMatch(/Cannot change order status/i);

    // Valid cancellation: pending -> cancelled restores stock
    const cancelledOrder = { id: 51, user_id: 7, status: 'cancelled', payment_status: 'pending', items: [{ product_id: 4, qty: 3 }] };
    mockClient.query
      .mockResolvedValueOnce({
        rows: [{ id: 51, user_id: 7, status: 'pending', payment_status: 'pending', items: [{ product_id: 4, qty: 3 }] }],
      })
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({}) // Restore stock UPDATE products
      .mockResolvedValueOnce({ rows: [cancelledOrder] }) // UPDATE orders
      .mockResolvedValueOnce({}); // COMMIT

    const okRes = createMockRes();
    await handler({ params: { id: '51' }, user: { id: 7, role: 'retail' }, body: { status: 'cancelled' } }, okRes);
    expect(okRes.statusCode).toBe(200);
    const restoreCall = mockClient.query.mock.calls.find(([sql]) => String(sql).includes('stock = stock + $1'));
    expect(restoreCall[1]).toEqual([3, 4]);
  });

  it('restricts reverting or refunding accepted payments strictly to super_admin with audit logging', async () => {
    const handler = getRouteHandler('put', '/:id');
    const paidOrder = {
      id: 77,
      user_id: 7,
      status: 'processing',
      payment_method: 'cod',
      payment_status: 'paid',
      items: [],
    };

    // Regular admin blocked from reverting paid -> pending
    mockClient.query.mockResolvedValueOnce({ rows: [paidOrder] });
    const adminRes = createMockRes();
    await handler(
      { params: { id: '77' }, user: { id: 2, role: 'admin', email: 'admin@swipe.com' }, body: { payment_status: 'pending' } },
      adminRes
    );
    expect(adminRes.statusCode).toBe(403);
    expect(adminRes.body.message).toMatch(/Only Super Admin/i);

    // Super admin allowed to refund paid -> refunded and records audit log
    const refundedOrder = { ...paidOrder, payment_status: 'refunded' };
    mockClient.query
      .mockResolvedValueOnce({ rows: [paidOrder] })
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({ rows: [refundedOrder] }) // UPDATE orders
      .mockResolvedValueOnce({}) // INSERT audit_logs
      .mockResolvedValueOnce({}); // COMMIT

    const superRes = createMockRes();
    await handler(
      { params: { id: '77' }, user: { id: 1, role: 'super_admin', email: 'super@swipe.com' }, body: { payment_status: 'refunded' } },
      superRes
    );
    expect(superRes.statusCode).toBe(200);
    expect(superRes.body.payment_status).toBe('refunded');
    const auditCall = mockClient.query.mock.calls.find(([sql]) => String(sql).includes('INSERT INTO audit_logs'));
    expect(auditCall).toBeTruthy();
    expect(auditCall[0]).toContain("'payment_status_change'");
    expect(auditCall[1][4]).toBe('paid');
    expect(auditCall[1][5]).toBe('refunded');
  });
});
