import jwt from 'jsonwebtoken';
import { query } from '../db.js';

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error('CRITICAL: JWT_SECRET environment variable is not set. Server cannot start.');
}

export const ROLES = ['super_admin', 'admin', 'wholesale', 'retail'];

export function normalizeRole(role) {
  if (role === 'user' || !role) return 'retail';
  if (role === 'b2b') return 'wholesale';
  if (ROLES.includes(role)) return role;
  return 'retail';
}

export function isAdminRole(role) {
  const normalized = normalizeRole(role);
  return normalized === 'admin' || normalized === 'super_admin';
}

export function isSuperAdminRole(role) {
  return normalizeRole(role) === 'super_admin';
}

export function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    req.user = null;
    return next();
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      req.user = null;
    } else {
      req.user = { ...user, role: normalizeRole(user.role) };
    }
    next();
  });
}

export function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ message: 'Authentication required' });
  }
  next();
}

export async function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ message: 'Authentication required' });
  }
  try {
    // Always fetch the freshest user from the database so role changes take
    // effect immediately instead of relying on a potentially stale JWT claim.
    const result = await query('SELECT id, role FROM users WHERE id = $1', [req.user.id]);
    const dbUser = result.rows[0];
    const role = dbUser ? normalizeRole(dbUser.role) : null;
    if (!dbUser || !isAdminRole(role)) {
      return res.status(403).json({ message: 'Admin access required' });
    }
    // Attach the fresh role so downstream handlers see the current value.
    req.user.role = role;
    next();
  } catch (error) {
    next(error);
  }
}

export async function requireSuperAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ message: 'Authentication required' });
  }
  try {
    const result = await query('SELECT id, role FROM users WHERE id = $1', [req.user.id]);
    const dbUser = result.rows[0];
    const role = dbUser ? normalizeRole(dbUser.role) : null;
    if (!dbUser || !isSuperAdminRole(role)) {
      return res.status(403).json({ message: 'Super admin access required' });
    }
    req.user.role = role;
    next();
  } catch (error) {
    next(error);
  }
}
