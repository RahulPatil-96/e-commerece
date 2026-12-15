import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockQuery = vi.fn();

vi.mock('../../db.js', () => ({
  query: (...args) => mockQuery(...args),
}));

vi.mock('../../middleware/auth.js', () => ({
  authenticateToken: (_req, _res, next) => next(),
  requireAdmin: (_req, _res, next) => next(),
}));

vi.mock('../../utils/logger.js', () => ({
  default: { info: vi.fn(), error: vi.fn(), warn: vi.fn() },
}));

import reportsRouter from '../reports.js';

function getRouteHandler(method, path) {
  const layer = reportsRouter.stack.find(
    (l) => l.route && l.route.path === path && l.route.methods[method]
  );
  if (!layer) throw new Error(`Route ${method.toUpperCase()} ${path} not found`);
  return layer.route.stack[layer.route.stack.length - 1].handle;
}

describe('GET /api/reports/overview', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns aggregated KPI, graph series, stock, and order location metrics', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ total_revenue: '12500.00' }] }) // revenue
      .mockResolvedValueOnce({ rows: [{ total_orders: 14 }] }) // total orders
      .mockResolvedValueOnce({ rows: [{ paid_orders: 9 }] }) // paid orders
      .mockResolvedValueOnce({ rows: [{ total_users: 28 }] }) // users
      .mockResolvedValueOnce({ rows: [{ total_products: 12 }] }) // products
      .mockResolvedValueOnce({ rows: [{ total_stock: '640' }] }) // stock sum
      .mockResolvedValueOnce({ rows: [{ pending_orders: 4 }] }) // pending orders
      .mockResolvedValueOnce({ rows: [{ low_stock_count: 2 }] }) // low stock
      .mockResolvedValueOnce({ rows: [{ out_of_stock_count: 1 }] }) // out of stock
      .mockResolvedValueOnce({ rows: [{ new_inquiries: 3 }] }) // inquiries
      .mockResolvedValueOnce({
        rows: [
          {
            id: 101,
            customer_name: 'Aarav Mehta',
            city: 'Bengaluru',
            state: 'Karnataka',
            total: '1499',
            status: 'pending',
            payment_status: 'paid',
            payment_method: 'cod',
            order_type: 'retail',
            created_at: '2026-12-15T06:00:00Z',
          },
        ],
      }) // recentOrders
      .mockResolvedValueOnce({ rows: [{ name: 'Artisan Journal', units_sold: 10, revenue: '6990' }] }) // topProducts
      .mockResolvedValueOnce({
        rows: [{ day: '2026-12-15', orders: 2, paid_orders: 1, revenue: '1499', gross_value: '2198' }],
      }) // ordersByDay
      .mockResolvedValueOnce({ rows: [{ status: 'pending', count: 4 }] }) // ordersByStatus
      .mockResolvedValueOnce({ rows: [{ payment_status: 'paid', count: 9, amount: '12500' }] }) // paymentBreakdown
      .mockResolvedValueOnce({
        rows: [{ category: 'Notebooks', sku_count: 5, total_stock: 300, low_stock_skus: 1 }],
      }) // stockByCategory
      .mockResolvedValueOnce({
        rows: [{ id: 1, name: 'Brass Pen', category: 'Pens', stock: 4, price: '899' }],
      }) // lowStockItems
      .mockResolvedValueOnce({
        rows: [{ city: 'Bengaluru', state: 'Karnataka', order_count: 6, paid_count: 4, revenue: '8400' }],
      }); // ordersByLocation

    const handler = getRouteHandler('get', '/overview');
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

    await handler({}, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.totalRevenue).toBe(12500);
    expect(res.body.totalOrders).toBe(14);
    expect(res.body.totalStockUnits).toBe(640);
    expect(res.body.ordersByDay).toHaveLength(1);
    expect(res.body.stockByCategory[0]).toEqual({
      category: 'Notebooks',
      skuCount: 5,
      totalStock: 300,
      lowStockSkus: 1,
    });
    expect(res.body.ordersByLocation[0]).toEqual({
      city: 'Bengaluru',
      state: 'Karnataka',
      orderCount: 6,
      paidCount: 4,
      revenue: 8400,
    });
  });
});
