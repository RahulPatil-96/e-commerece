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

vi.mock('../../utils/email.js', () => ({
  sendEmail: vi.fn(async () => {}),
}));

vi.mock('../../utils/logger.js', () => ({
  default: { info: vi.fn(), error: vi.fn(), warn: vi.fn() },
}));

import { query } from '../../db.js';
import inquiriesRouter from '../inquiries.js';

function getRouteHandler(method, path) {
  const layer = inquiriesRouter.stack.find(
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

describe('B2B inquiry wholesale promotion workflow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('approves inquiry, promotes matching retail user to wholesale, and logs audit entry', async () => {
    const handler = getRouteHandler('post', '/:id/promote-wholesale');
    vi.mocked(query)
      .mockResolvedValueOnce({ rows: [{ id: 7, company_name: 'Acme Co', email: 'buyer@acme.com', status: 'new' }] })
      .mockResolvedValueOnce({ rows: [{ id: 21, email: 'buyer@acme.com', role: 'retail', is_verified: true }] })
      .mockResolvedValueOnce({ rows: [{ id: 21, email: 'buyer@acme.com', role: 'wholesale', is_verified: true }] })
      .mockResolvedValueOnce({ rows: [{ id: 1 }] })
      .mockResolvedValueOnce({ rows: [{ id: 7, company_name: 'Acme Co', email: 'buyer@acme.com', status: 'approved' }] });

    const req = { params: { id: '7' }, user: { id: 1, email: 'admin@swipe.com', role: 'super_admin' } };
    const res = createMockRes();
    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.user.role).toBe('wholesale');
    expect(res.body.inquiry.status).toBe('approved');
    expect(String(query.mock.calls[3][0])).toContain('INSERT INTO audit_logs');
  });

  it('returns 404 when no registered user matches inquiry email', async () => {
    const handler = getRouteHandler('post', '/:id/promote-wholesale');
    vi.mocked(query)
      .mockResolvedValueOnce({ rows: [{ id: 7, company_name: 'Acme Co', email: 'missing@acme.com', status: 'new' }] })
      .mockResolvedValueOnce({ rows: [] });

    const req = { params: { id: '7' }, user: { id: 1, role: 'admin' } };
    const res = createMockRes();
    await handler(req, res);

    expect(res.statusCode).toBe(404);
    expect(res.body.message).toMatch(/No registered account/i);
  });
});
