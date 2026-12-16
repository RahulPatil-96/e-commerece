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
    requireAuth: (_req, _res, next) => next(),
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
import usersRouter from '../users.js';

function getRouteHandler(method, path) {
  const layer = usersRouter.stack.find(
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

describe('users role hierarchy routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('allows admin to promote retail user to wholesale and records audit log', async () => {
    const handler = getRouteHandler('put', '/:id/role');
    vi.mocked(query)
      .mockResolvedValueOnce({ rows: [{ id: 10, email: 'buyer@test.com', role: 'retail' }] })
      .mockResolvedValueOnce({ rows: [{ id: 10, email: 'buyer@test.com', role: 'wholesale', is_verified: true }] })
      .mockResolvedValueOnce({ rows: [{ id: 1 }] });

    const req = { params: { id: '10' }, user: { id: 2, email: 'admin@test.com', role: 'admin' }, body: { role: 'wholesale' } };
    const res = createMockRes();
    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.role).toBe('wholesale');
    expect(query).toHaveBeenCalledTimes(3);
    expect(String(query.mock.calls[2][0])).toContain('INSERT INTO audit_logs');
    expect(query.mock.calls[2][1]).toEqual([2, 10, 'admin@test.com', 'buyer@test.com', 'retail', 'wholesale', null]);
  });

  it('allows admin to demote wholesale user to retail and records audit log', async () => {
    const handler = getRouteHandler('put', '/:id/role');
    vi.mocked(query)
      .mockResolvedValueOnce({ rows: [{ id: 10, email: 'buyer@test.com', role: 'wholesale' }] })
      .mockResolvedValueOnce({ rows: [{ id: 10, email: 'buyer@test.com', role: 'retail', is_verified: true }] })
      .mockResolvedValueOnce({ rows: [{ id: 2 }] });

    const req = { params: { id: '10' }, user: { id: 2, email: 'admin@test.com', role: 'admin' }, body: { role: 'retail' } };
    const res = createMockRes();
    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.role).toBe('retail');
    expect(String(query.mock.calls[2][0])).toContain('INSERT INTO audit_logs');
  });

  it('forbids admin from promoting a user to admin or super_admin', async () => {
    const handler = getRouteHandler('put', '/:id/role');
    vi.mocked(query).mockResolvedValueOnce({
      rows: [{ id: 10, email: 'buyer@test.com', role: 'wholesale' }],
    });

    const req = { params: { id: '10' }, user: { id: 2, role: 'admin' }, body: { role: 'admin' } };
    const res = createMockRes();
    await handler(req, res);

    expect(res.statusCode).toBe(403);
    expect(res.body.message).toMatch(/retail and wholesale/i);
  });

  it('forbids admin from demoting an admin or super_admin', async () => {
    const handler = getRouteHandler('put', '/:id/role');
    vi.mocked(query).mockResolvedValueOnce({
      rows: [{ id: 1, email: 'boss@test.com', role: 'super_admin' }],
    });

    const req = { params: { id: '1' }, user: { id: 2, role: 'admin' }, body: { role: 'retail' } };
    const res = createMockRes();
    await handler(req, res);

    expect(res.statusCode).toBe(403);
  });

  it('allows super_admin to promote or demote any other user across all roles', async () => {
    const handler = getRouteHandler('put', '/:id/role');
    vi.mocked(query)
      .mockResolvedValueOnce({ rows: [{ id: 10, email: 'staff@test.com', role: 'retail' }] })
      .mockResolvedValueOnce({ rows: [{ id: 10, email: 'staff@test.com', role: 'admin', is_verified: true }] })
      .mockResolvedValueOnce({ rows: [{ id: 3 }] });

    const req = { params: { id: '10' }, user: { id: 1, email: 'admin@swipe.com', role: 'super_admin' }, body: { role: 'admin' } };
    const res = createMockRes();
    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.role).toBe('admin');
  });

  it('fetches role change audit logs', async () => {
    const handler = getRouteHandler('get', '/audit-logs');
    vi.mocked(query).mockResolvedValueOnce({
      rows: [{ id: 1, actor_email: 'admin@swipe.com', target_email: 'buyer@test.com', old_role: 'retail', new_role: 'wholesale' }],
    });

    const req = { user: { id: 1, role: 'super_admin' }, query: {} };
    const res = createMockRes();
    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].new_role).toBe('wholesale');
  });

  it('prevents users from modifying their own role', async () => {
    const handler = getRouteHandler('put', '/:id/role');
    const req = { params: { id: '1' }, user: { id: 1, role: 'super_admin' }, body: { role: 'retail' } };
    const res = createMockRes();
    await handler(req, res);

    expect(res.statusCode).toBe(400);
    expect(res.body.message).toMatch(/own role/i);
  });

  it('forbids admin from creating admin accounts', async () => {
    const handler = getRouteHandler('post', '/');
    const req = {
      user: { id: 2, role: 'admin' },
      body: { email: 'newadmin@test.com', password: 'password123', role: 'admin' },
    };
    const res = createMockRes();
    await handler(req, res);

    expect(res.statusCode).toBe(403);
  });
});
