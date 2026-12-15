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
  sendEmail: vi.fn(async () => {}),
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
});
