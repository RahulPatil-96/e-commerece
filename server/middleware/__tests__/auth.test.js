import { beforeEach, describe, expect, it, vi } from 'vitest';
import jwt from 'jsonwebtoken';

const { mockQuery } = vi.hoisted(() => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret';
  return { mockQuery: vi.fn() };
});

vi.mock('../../db.js', () => ({
  query: mockQuery,
  pool: { connect: vi.fn(), on: vi.fn() },
}));

import {
  normalizeRole,
  isAdminRole,
  isSuperAdminRole,
  authenticateToken,
  requireAuth,
  requireAdmin,
  requireSuperAdmin,
} from '../auth.js';

function createRes() {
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

describe('auth middleware & role helpers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('normalizes legacy roles correctly', () => {
    expect(normalizeRole(undefined)).toBe('retail');
    expect(normalizeRole('user')).toBe('retail');
    expect(normalizeRole('b2b')).toBe('wholesale');
    expect(normalizeRole('wholesale')).toBe('wholesale');
    expect(normalizeRole('admin')).toBe('admin');
    expect(normalizeRole('super_admin')).toBe('super_admin');
    expect(normalizeRole('unknown')).toBe('retail');
  });

  it('checks admin and super_admin predicates strictly', () => {
    expect(isAdminRole('retail')).toBe(false);
    expect(isAdminRole('wholesale')).toBe(false);
    expect(isAdminRole('admin')).toBe(true);
    expect(isAdminRole('super_admin')).toBe(true);
    expect(isSuperAdminRole('admin')).toBe(false);
    expect(isSuperAdminRole('super_admin')).toBe(true);
  });

  it('authenticateToken populates req.user for valid bearer JWT and null for invalid/missing', async () => {
    const token = jwt.sign({ id: 5, email: 'a@b.com', role: 'b2b' }, process.env.JWT_SECRET);
    const req1 = { headers: { authorization: `Bearer ${token}` } };
    const next1 = vi.fn();
    await new Promise((resolve) => {
      authenticateToken(req1, createRes(), () => {
        next1();
        resolve();
      });
    });
    expect(next1).toHaveBeenCalled();
    expect(req1.user).toMatchObject({ id: 5, email: 'a@b.com', role: 'wholesale' });

    const req2 = { headers: { authorization: 'Bearer invalid.jwt.token' } };
    const next2 = vi.fn();
    await new Promise((resolve) => {
      authenticateToken(req2, createRes(), () => {
        next2();
        resolve();
      });
    });
    expect(req2.user).toBeNull();
  });

  it('requireAuth blocks unauthenticated requests with 401', () => {
    const res = createRes();
    const next = vi.fn();
    requireAuth({ user: null }, res, next);
    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('requireAdmin checks fresh DB role and blocks retail/wholesale users with 403', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ id: 2, role: 'retail' }] });
    const res = createRes();
    const next = vi.fn();
    await requireAdmin({ user: { id: 2, role: 'admin' } }, res, next);
    expect(res.statusCode).toBe(403);
    expect(next).not.toHaveBeenCalled();

    mockQuery.mockResolvedValueOnce({ rows: [{ id: 3, role: 'admin' }] });
    const reqAdmin = { user: { id: 3, role: 'retail' } };
    const nextAdmin = vi.fn();
    await requireAdmin(reqAdmin, createRes(), nextAdmin);
    expect(nextAdmin).toHaveBeenCalled();
    expect(reqAdmin.user.role).toBe('admin');
  });

  it('requireSuperAdmin blocks regular admins and permits super_admin', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ id: 10, role: 'admin' }] });
    const res = createRes();
    const next = vi.fn();
    await requireSuperAdmin({ user: { id: 10, role: 'super_admin' } }, res, next);
    expect(res.statusCode).toBe(403);
    expect(next).not.toHaveBeenCalled();

    mockQuery.mockResolvedValueOnce({ rows: [{ id: 1, role: 'super_admin' }] });
    const nextSuper = vi.fn();
    await requireSuperAdmin({ user: { id: 1, role: 'super_admin' } }, createRes(), nextSuper);
    expect(nextSuper).toHaveBeenCalled();
  });
});
