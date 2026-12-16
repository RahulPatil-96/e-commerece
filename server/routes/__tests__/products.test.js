import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret';
});

vi.mock('../../db.js', () => ({
  query: vi.fn(),
}));

vi.mock('../../middleware/auth.js', async () => {
  const actual = await vi.importActual('../../middleware/auth.js');
  return {
    ...actual,
    authenticateToken: (req, _res, next) => next(),
    requireAdmin: (_req, _res, next) => next(),
  };
});

vi.mock('../../utils/logger.js', () => ({
  default: { info: vi.fn(), error: vi.fn(), warn: vi.fn() },
}));

import { query } from '../../db.js';
import productsRouter from '../products.js';

function getRouteHandler(method, path) {
  const layer = productsRouter.stack.find(
    (l) => l.route && l.route.path === path && l.route.methods[method]
  );
  if (!layer) throw new Error(`Route ${method.toUpperCase()} ${path} not found`);
  return layer.route.stack[layer.route.stack.length - 1].handle;
}

function createMockRes() {
  return {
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
}

const SAMPLE_ROW = {
  id: 5,
  name: 'Artisan Journal',
  slug: 'artisan-journal',
  price: '699.00',
  wholesale_price: '499.00',
  audience: 'both',
  bulk_min_qty: 10,
  stock: 50,
  gallery: '[]',
  tags: '[]',
};

describe('products role-based visibility and pricing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('filters products to retail & hides wholesale price for retail users', async () => {
    const handler = getRouteHandler('get', '/');
    vi.mocked(query)
      .mockResolvedValueOnce({ rows: [{ role: 'retail' }] })
      .mockResolvedValueOnce({ rows: [{ count: '1' }] })
      .mockResolvedValueOnce({ rows: [SAMPLE_ROW] });

    const req = { user: { id: 10, role: 'retail' }, query: { audience: 'wholesale' } };
    const res = createMockRes();
    await handler(req, res);

    expect(res.statusCode).toBe(200);
    // Forced retail audience filter even if client passed ?audience=wholesale
    expect(query.mock.calls[2][1]).toContain('retail');
    expect(res.body.products[0].price).toBe(699);
    expect(res.body.products[0].wholesale_price).toBeNull();
    expect(res.body.products[0].bulk_min_qty).toBe(1);
  });

  it('filters products to wholesale & returns wholesale price as price for wholesale users', async () => {
    const handler = getRouteHandler('get', '/');
    vi.mocked(query)
      .mockResolvedValueOnce({ rows: [{ role: 'wholesale' }] })
      .mockResolvedValueOnce({ rows: [{ count: '1' }] })
      .mockResolvedValueOnce({ rows: [SAMPLE_ROW] });

    const req = { user: { id: 11, role: 'wholesale' }, query: {} };
    const res = createMockRes();
    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(query.mock.calls[2][1]).toContain('wholesale');
    expect(res.body.products[0].price).toBe(499);
    expect(res.body.products[0].wholesale_price).toBe(499);
    expect(res.body.products[0].bulk_min_qty).toBe(10);
  });

  it('returns 404 when a retail user requests a wholesale-only product detail', async () => {
    const handler = getRouteHandler('get', '/:id');
    vi.mocked(query)
      .mockResolvedValueOnce({ rows: [{ role: 'retail' }] })
      .mockResolvedValueOnce({ rows: [{ ...SAMPLE_ROW, audience: 'wholesale' }] });

    const req = { user: { id: 10, role: 'retail' }, params: { id: '5' } };
    const res = createMockRes();
    await handler(req, res);

    expect(res.statusCode).toBe(404);
  });

  it('returns 404 when a wholesale user requests a retail-only product detail', async () => {
    const handler = getRouteHandler('get', '/:id');
    vi.mocked(query)
      .mockResolvedValueOnce({ rows: [{ role: 'wholesale' }] })
      .mockResolvedValueOnce({ rows: [{ ...SAMPLE_ROW, audience: 'retail' }] });

    const req = { user: { id: 11, role: 'wholesale' }, params: { id: '5' } };
    const res = createMockRes();
    await handler(req, res);

    expect(res.statusCode).toBe(404);
  });

  it('exposes both retail and wholesale prices to admin/super_admin', async () => {
    const handler = getRouteHandler('get', '/:id');
    vi.mocked(query)
      .mockResolvedValueOnce({ rows: [{ role: 'super_admin' }] })
      .mockResolvedValueOnce({ rows: [{ ...SAMPLE_ROW, audience: 'wholesale' }] });

    const req = { user: { id: 1, role: 'super_admin' }, params: { id: '5' } };
    const res = createMockRes();
    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.price).toBe(699);
    expect(res.body.wholesale_price).toBe(499);
  });
});
