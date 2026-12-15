import express from 'express';
import { query } from '../db.js';
import { authenticateToken, requireAdmin } from '../middleware/auth.js';
import logger from '../utils/logger.js';

const router = express.Router();
router.use(authenticateToken);

// GET /api/reports/overview — dashboard metrics & analytics (admin only)
router.get('/overview', requireAdmin, async (req, res) => {
  try {
    const [
      revenueResult,
      ordersResult,
      paidOrdersResult,
      usersResult,
      productsResult,
      stockSumResult,
      pendingResult,
      lowStockResult,
      outOfStockResult,
      inquiriesResult,
      recentResult,
      topResult,
      dailySeriesResult,
      statusBreakdownResult,
      paymentBreakdownResult,
      stockByCategoryResult,
      lowStockItemsResult,
      locationResult,
    ] = await Promise.all([
      query(`SELECT COALESCE(SUM(total), 0)::NUMERIC(12,2) AS total_revenue FROM orders WHERE payment_status = 'paid'`),
      query(`SELECT COUNT(*)::int AS total_orders FROM orders`),
      query(`SELECT COUNT(*)::int AS paid_orders FROM orders WHERE payment_status = 'paid'`),
      query(`SELECT COUNT(*)::int AS total_users FROM users`),
      query(`SELECT COUNT(*)::int AS total_products FROM products`),
      query(`SELECT COALESCE(SUM(stock), 0)::bigint AS total_stock FROM products`),
      query(`SELECT COUNT(*)::int AS pending_orders FROM orders WHERE status = 'pending'`),
      query(`SELECT COUNT(*)::int AS low_stock_count FROM products WHERE stock <= 10`),
      query(`SELECT COUNT(*)::int AS out_of_stock_count FROM products WHERE stock <= 0`),
      query(`SELECT COUNT(*)::int AS new_inquiries FROM b2b_inquiries WHERE status = 'new'`),
      query(`SELECT id, customer_name, city, state, total, status, payment_status, payment_method, order_type, created_at FROM orders ORDER BY created_at DESC LIMIT 8`),
      query(`
        SELECT oi->>'name' AS name,
               SUM((oi->>'qty')::int)::int AS units_sold,
               SUM((oi->>'qty')::int * (oi->>'price')::numeric)::NUMERIC(12,2) AS revenue
        FROM orders o
        CROSS JOIN LATERAL jsonb_array_elements(o.items::jsonb) AS oi
        WHERE o.payment_status = 'paid'
        GROUP BY oi->>'name'
        ORDER BY units_sold DESC
        LIMIT 8
      `),
      query(`
        SELECT d::date AS day,
               COALESCE(COUNT(o.id), 0)::int AS orders,
               COALESCE(COUNT(o.id) FILTER (WHERE o.payment_status = 'paid'), 0)::int AS paid_orders,
               COALESCE(SUM(o.total) FILTER (WHERE o.payment_status = 'paid'), 0)::NUMERIC(12,2) AS revenue,
               COALESCE(SUM(o.total), 0)::NUMERIC(12,2) AS gross_value
        FROM generate_series(CURRENT_DATE - INTERVAL '29 days', CURRENT_DATE, INTERVAL '1 day') AS d
        LEFT JOIN orders o ON o.created_at::date = d::date
        GROUP BY d::date
        ORDER BY d::date ASC
      `),
      query(`
        SELECT status, COUNT(*)::int AS count
        FROM orders
        GROUP BY status
      `),
      query(`
        SELECT payment_status,
               COUNT(*)::int AS count,
               COALESCE(SUM(total), 0)::NUMERIC(12,2) AS amount
        FROM orders
        GROUP BY payment_status
      `),
      query(`
        SELECT COALESCE(NULLIF(TRIM(category), ''), 'Uncategorized') AS category,
               COUNT(*)::int AS sku_count,
               COALESCE(SUM(stock), 0)::int AS total_stock,
               COUNT(*) FILTER (WHERE stock <= 20)::int AS low_stock_skus
        FROM products
        GROUP BY COALESCE(NULLIF(TRIM(category), ''), 'Uncategorized')
        ORDER BY total_stock DESC
      `),
      query(`
        SELECT id, name, category, stock, price
        FROM products
        ORDER BY stock ASC, id ASC
        LIMIT 10
      `),
      query(`
        SELECT COALESCE(NULLIF(TRIM(city), ''), 'Unknown') AS city,
               COALESCE(NULLIF(TRIM(state), ''), '') AS state,
               COUNT(*)::int AS order_count,
               COUNT(*) FILTER (WHERE payment_status = 'paid')::int AS paid_count,
               COALESCE(SUM(total), 0)::NUMERIC(12,2) AS revenue
        FROM orders
        GROUP BY COALESCE(NULLIF(TRIM(city), ''), 'Unknown'), COALESCE(NULLIF(TRIM(state), ''), '')
        ORDER BY order_count DESC, revenue DESC
      `),
    ]);

    return res.json({
      totalRevenue: Number(revenueResult.rows[0]?.total_revenue) || 0,
      totalOrders: Number(ordersResult.rows[0]?.total_orders) || 0,
      paidOrders: Number(paidOrdersResult.rows[0]?.paid_orders) || 0,
      totalUsers: Number(usersResult.rows[0]?.total_users) || 0,
      totalProducts: Number(productsResult.rows[0]?.total_products) || 0,
      totalStockUnits: Number(stockSumResult.rows[0]?.total_stock) || 0,
      pendingOrders: Number(pendingResult.rows[0]?.pending_orders) || 0,
      lowStockProducts: Number(lowStockResult.rows[0]?.low_stock_count) || 0,
      outOfStockProducts: Number(outOfStockResult.rows[0]?.out_of_stock_count) || 0,
      newInquiries: Number(inquiriesResult.rows[0]?.new_inquiries) || 0,
      recentOrders: recentResult.rows.map((row) => ({
        id: row.id,
        customer_name: row.customer_name,
        city: row.city || '',
        state: row.state || '',
        total: Number(row.total),
        status: row.status,
        payment_status: row.payment_status || 'pending',
        payment_method: row.payment_method || 'cod',
        order_type: row.order_type || 'retail',
        created_at: row.created_at,
      })),
      topProducts: topResult.rows.map((row) => ({
        name: row.name,
        units_sold: Number(row.units_sold) || 0,
        revenue: Number(row.revenue) || 0,
      })),
      ordersByDay: dailySeriesResult.rows.map((row) => ({
        date: row.day instanceof Date ? row.day.toISOString().slice(0, 10) : String(row.day).slice(0, 10),
        orders: Number(row.orders) || 0,
        paidOrders: Number(row.paid_orders) || 0,
        revenue: Number(row.revenue) || 0,
        grossValue: Number(row.gross_value) || 0,
      })),
      ordersByStatus: statusBreakdownResult.rows.map((row) => ({
        status: row.status,
        count: Number(row.count) || 0,
      })),
      paymentBreakdown: paymentBreakdownResult.rows.map((row) => ({
        payment_status: row.payment_status || 'pending',
        count: Number(row.count) || 0,
        amount: Number(row.amount) || 0,
      })),
      stockByCategory: stockByCategoryResult.rows.map((row) => ({
        category: row.category,
        skuCount: Number(row.sku_count) || 0,
        totalStock: Number(row.total_stock) || 0,
        lowStockSkus: Number(row.low_stock_skus) || 0,
      })),
      lowStockItems: lowStockItemsResult.rows.map((row) => ({
        id: row.id,
        name: row.name,
        category: row.category,
        stock: Number(row.stock) || 0,
        price: Number(row.price) || 0,
      })),
      ordersByLocation: locationResult.rows.map((row) => ({
        city: row.city,
        state: row.state,
        orderCount: Number(row.order_count) || 0,
        paidCount: Number(row.paid_count) || 0,
        revenue: Number(row.revenue) || 0,
      })),
    });
  } catch (error) {
    logger.error('Fetch reports overview error:', { error: error.message, stack: error.stack });
    res.status(500).json({ message: 'Failed to fetch reports overview' });
  }
});

// GET /api/reports/product-sales — top products from materialized view (admin only)
router.get('/product-sales', requireAdmin, async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit, 10) || 10, 100);
    // Materialized view mv_product_sales_summary created in schema.sql
    const result = await query(
      `SELECT * FROM mv_product_sales_summary ORDER BY total_revenue DESC LIMIT $1`,
      [limit]
    );
    return res.json(result.rows);
  } catch (error) {
    logger.error('Fetch product sales report error:', { error: error.message, stack: error.stack });
    res.status(500).json({ message: 'Failed to fetch product sales report' });
  }
});

// GET /api/reports/daily-orders — daily order summary from materialized view (admin only)
router.get('/daily-orders', requireAdmin, async (req, res) => {
  try {
    const days = Math.min(parseInt(req.query.days, 10) || 30, 365);
    // Materialized view mv_daily_orders_summary created in schema.sql
    const result = await query(
      `SELECT * FROM mv_daily_orders_summary
       WHERE order_date >= CURRENT_DATE - ($1 || ' days')::interval
       ORDER BY order_date ASC`,
      [days]
    );
    return res.json(result.rows);
  } catch (error) {
    logger.error('Fetch daily orders report error:', { error: error.message, stack: error.stack });
    res.status(500).json({ message: 'Failed to fetch daily orders report' });
  }
});

export default router;

