import express from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query } from '../db.js';
import { authenticateToken, requireAuth, requireAdmin, normalizeRole, isAdminRole, isSuperAdminRole } from '../middleware/auth.js';
import { formatProduct } from './products.js';
import { sendEmail } from '../utils/email.js';
import logger from '../utils/logger.js';

const router = express.Router();
router.use(authenticateToken);

const ROLE_ENUM = ['retail', 'wholesale', 'admin', 'super_admin'];
const ADMIN_MANAGEABLE_ROLES = ['retail', 'wholesale'];

const roleSchema = z.object({
  role: z.enum(ROLE_ENUM),
});

const createUserSchema = z.object({
  email: z.string().email('Valid email is required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  role: z.enum(ROLE_ENUM).optional(),
});

const userUpdateSchema = z.object({
  first_name: z.string().max(100).optional(),
  last_name: z.string().max(100).optional(),
  phone: z.string().regex(/^\d{10}$/, 'Phone must be 10 digits').or(z.literal('')).optional(),
});

const passwordChangeSchema = z.object({
  current_password: z.string().min(8),
  new_password: z.string().min(8),
});

// Helper function to format user
function formatUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    first_name: row.first_name || '',
    last_name: row.last_name || '',
    phone: row.phone || '',
    role: normalizeRole(row.role),
    is_verified: row.is_verified,
    avatar_url: row.avatar_url || null,
    auth_provider: row.auth_provider || 'local',
    created_at: row.created_at,
  };
}

// GET /api/users — list all users (admin / super_admin)
router.get('/', requireAdmin, async (req, res) => {
  try {
    const result = await query(
      'SELECT id, email, first_name, last_name, phone, role, is_verified, auth_provider, created_at FROM users ORDER BY created_at DESC'
    );
    return res.json(result.rows.map((row) => ({ ...row, role: normalizeRole(row.role) })));
  } catch (error) {
    logger.error('Fetch users error:', { error: error.message, stack: error.stack });
    res.status(500).json({ message: 'Failed to fetch users' });
  }
});

// POST /api/users — create a new user (admin can create retail/wholesale; super_admin can create any role)
router.post('/', requireAdmin, async (req, res) => {
  try {
    const { email, password, role } = createUserSchema.parse(req.body);
    const normalizedEmail = email.trim().toLowerCase();
    const userRole = normalizeRole(role || 'retail');

    if (!isSuperAdminRole(req.user.role) && !ADMIN_MANAGEABLE_ROLES.includes(userRole)) {
      return res.status(403).json({
        message: 'Only Super Admin can create Admin or Super Admin accounts',
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const existing = await query('SELECT id FROM users WHERE LOWER(email) = LOWER($1)', [normalizedEmail]);
    if (existing.rows.length > 0) {
      return res.status(400).json({ message: 'A user with this email already exists' });
    }

    const result = await query(
      'INSERT INTO users (email, password_hash, role, is_verified) VALUES ($1, $2, $3, TRUE) RETURNING id, email, role, is_verified, created_at',
      [normalizedEmail, passwordHash, userRole]
    );
    return res.json({ ...result.rows[0], role: normalizeRole(result.rows[0].role) });
  } catch (error) {
    logger.error('Create user error:', { error: error.message, stack: error.stack });
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: error.errors[0]?.message || 'Invalid user input' });
    }
    res.status(400).json({ message: 'Failed to create user' });
  }
});

// ============================================================================
// PERSONAL ACCOUNT ENDPOINTS (authenticated users)
// ============================================================================

// GET /api/users/me — Get current user profile
router.get('/me', requireAuth, async (req, res) => {
  try {
    const result = await query('SELECT id, email, role, is_verified, first_name, last_name, phone, avatar_url, auth_provider, created_at, updated_at FROM users WHERE id = $1', [req.user.id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'User not found' });
    }
    return res.json(formatUser(result.rows[0]));
  } catch (error) {
    logger.error('Fetch user error:', { error: error.message, stack: error.stack });
    res.status(500).json({ message: 'Failed to fetch user profile' });
  }
});

// PUT /api/users/me — Update current user profile
router.put('/me', requireAuth, async (req, res) => {
  try {
    const updates = userUpdateSchema.parse(req.body);

    let sql = 'UPDATE users SET updated_at = CURRENT_TIMESTAMP';
    const params = [];

    if (updates.first_name !== undefined) {
      params.push(updates.first_name);
      sql += `, first_name = $${params.length}`;
    }
    if (updates.last_name !== undefined) {
      params.push(updates.last_name);
      sql += `, last_name = $${params.length}`;
    }
    if (updates.phone !== undefined) {
      params.push(updates.phone);
      sql += `, phone = $${params.length}`;
    }

    params.push(req.user.id);
    sql += ` WHERE id = $${params.length} RETURNING *`;

    const result = await query(sql, params);
    return res.json(formatUser(result.rows[0]));
  } catch (error) {
    logger.error('Update user error:', { error: error.message, stack: error.stack });
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Invalid input', errors: error.errors });
    }
    res.status(500).json({ message: 'Failed to update profile' });
  }
});

// POST /api/users/me/change-password — Change password
router.post('/me/change-password', requireAuth, async (req, res) => {
  try {
    const { current_password, new_password } = passwordChangeSchema.parse(req.body);

    // Fetch current password hash
    const userResult = await query('SELECT password_hash, email FROM users WHERE id = $1', [req.user.id]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Verify current password
    const isMatch = await bcrypt.compare(current_password, userResult.rows[0].password_hash);
    if (!isMatch) {
      return res.status(401).json({ message: 'Current password is incorrect' });
    }

    // Hash new password
    const newHash = await bcrypt.hash(new_password, 10);

    // Update password
    await query('UPDATE users SET password_hash = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [newHash, req.user.id]);

    // Send confirmation email
    try {
      await sendEmail({
        to: userResult.rows[0].email,
        subject: 'Password Changed - Swipe Account',
        text: 'Your password has been changed successfully. If this was not you, please contact support immediately.',
        html: '<p>Your password has been changed successfully.</p><p>If this was not you, please <a href="https://support.swipe.com">contact support</a> immediately.</p>',
      });
    } catch (emailError) {
      logger.warn('Password change confirmation email not sent:', { error: emailError.message });
    }

    return res.json({ message: 'Password changed successfully. Confirmation email sent.' });
  } catch (error) {
    logger.error('Change password error:', { error: error.message, stack: error.stack });
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Invalid input', errors: error.errors });
    }
    res.status(500).json({ message: 'Failed to change password' });
  }
});

// POST /api/users/me/delete-account — Delete user account
router.post('/me/delete-account', requireAuth, async (req, res) => {
  try {
    const { password } = req.body;

    // Fetch the user's auth provider & password hash.
    const userResult = await query('SELECT password_hash, auth_provider FROM users WHERE id = $1', [req.user.id]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({ message: 'User not found' });
    }

    const user = userResult.rows[0];
    const isGoogleUser = user.auth_provider === 'google' || !user.password_hash;

    // Google-only users have no password, so they can delete their account
    // without verifying a password.
    if (!isGoogleUser) {
      if (!password) {
        return res.status(400).json({ message: 'Password is required to delete account' });
      }
      const isMatch = await bcrypt.compare(password, user.password_hash);
      if (!isMatch) {
        return res.status(401).json({ message: 'Password is incorrect' });
      }
    }

    // Delete user
    await query('DELETE FROM users WHERE id = $1', [req.user.id]);
    return res.json({ message: 'Account deleted successfully' });
  } catch (error) {
    logger.error('Delete account error:', { error: error.message, stack: error.stack });
    res.status(500).json({ message: 'Failed to delete account' });
  }
});

// ============================================================================
// SAVED ADDRESSES ENDPOINTS (authenticated users)
// ============================================================================

const addressSchema = z.object({
  label: z.string().max(100).optional(),
  full_name: z.string().min(1, 'Full name is required'),
  phone: z.string().regex(/^\d{10}$/, 'Phone must be 10 digits'),
  address: z.string().min(1, 'Address is required'),
  city: z.string().min(1, 'City is required'),
  state: z.string().min(1, 'State is required'),
  pincode: z.string().regex(/^\d{6}$/, 'Pincode must be 6 digits'),
  is_default: z.boolean().optional(),
});

function formatAddress(row) {
  if (!row) return null;
  return {
    id: row.id,
    label: row.label || 'Home',
    full_name: row.full_name || '',
    phone: row.phone || '',
    address: row.address || '',
    city: row.city || '',
    state: row.state || '',
    pincode: row.pincode || '',
    is_default: Boolean(row.is_default),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

// GET /api/users/me/addresses — List current user's saved addresses
router.get('/me/addresses', requireAuth, async (req, res) => {
  try {
    const result = await query(
      'SELECT * FROM addresses WHERE user_id = $1 ORDER BY is_default DESC, created_at DESC',
      [req.user.id]
    );
    return res.json(result.rows.map(formatAddress));
  } catch (error) {
    logger.error('Fetch addresses error:', { error: error.message, stack: error.stack });
    res.status(500).json({ message: 'Failed to fetch addresses' });
  }
});

// POST /api/users/me/addresses — Create a new saved address
router.post('/me/addresses', requireAuth, async (req, res) => {
  try {
    const data = addressSchema.parse(req.body);
    const {
      label = 'Home',
      full_name,
      phone,
      address,
      city,
      state,
      pincode,
      is_default = false,
    } = data;

    // If this is set as default, clear other defaults for this user
    if (is_default) {
      await query('UPDATE addresses SET is_default = false WHERE user_id = $1', [req.user.id]);
    } else {
      // If user has no addresses yet, make the first one default
      const countResult = await query('SELECT COUNT(*)::int AS count FROM addresses WHERE user_id = $1', [req.user.id]);
      const count = countResult.rows[0]?.count || 0;
      if (count === 0) {
        // this will become the default
        // handled below
      }
    }

    const result = await query(
      `INSERT INTO addresses (user_id, label, full_name, phone, address, city, state, pincode, is_default)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [req.user.id, label, full_name, phone, address, city, state, pincode, is_default]
    );

    const newAddress = result.rows[0];
    // If this is the first address, make it default
    if (!is_default) {
      const countResult = await query('SELECT COUNT(*)::int AS count FROM addresses WHERE user_id = $1', [req.user.id]);
      const count = countResult.rows[0]?.count || 0;
      if (count === 1) {
        await query('UPDATE addresses SET is_default = true WHERE id = $1', [newAddress.id]);
        newAddress.is_default = true;
      }
    }

    return res.status(201).json(formatAddress(newAddress));
  } catch (error) {
    logger.error('Create address error:', { error: error.message, stack: error.stack });
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Invalid address', errors: error.errors });
    }
    res.status(500).json({ message: 'Failed to save address' });
  }
});

// PUT /api/users/me/addresses/:id — Update a saved address
router.put('/me/addresses/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const data = addressSchema.partial().parse(req.body);

    // Verify ownership
    const existing = await query('SELECT * FROM addresses WHERE id = $1 AND user_id = $2', [id, req.user.id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ message: 'Address not found' });
    }

    let sql = 'UPDATE addresses SET updated_at = CURRENT_TIMESTAMP';
    const params = [];
    const fields = ['label', 'full_name', 'phone', 'address', 'city', 'state', 'pincode', 'is_default'];
    for (const field of fields) {
      if (data[field] !== undefined) {
        params.push(data[field]);
        sql += `, ${field} = $${params.length}`;
      }
    }
    params.push(id);
    sql += ` WHERE id = $${params.length} RETURNING *`;

    // If setting as default, unset others
    if (data.is_default) {
      await query('UPDATE addresses SET is_default = false WHERE user_id = $1', [req.user.id]);
    }

    const result = await query(sql, params);
    return res.json(formatAddress(result.rows[0]));
  } catch (error) {
    logger.error('Update address error:', { error: error.message, stack: error.stack });
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Invalid address', errors: error.errors });
    }
    res.status(500).json({ message: 'Failed to update address' });
  }
});

// PUT /api/users/me/addresses/:id/default — Set an address as default
router.put('/me/addresses/:id/default', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;

    const existing = await query('SELECT id FROM addresses WHERE id = $1 AND user_id = $2', [id, req.user.id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ message: 'Address not found' });
    }

    await query('UPDATE addresses SET is_default = false WHERE user_id = $1', [req.user.id]);
    await query('UPDATE addresses SET is_default = true WHERE id = $1', [id]);

    const result = await query('SELECT * FROM addresses WHERE id = $1', [id]);
    return res.json(formatAddress(result.rows[0]));
  } catch (error) {
    logger.error('Set default address error:', { error: error.message, stack: error.stack });
    res.status(500).json({ message: 'Failed to set default address' });
  }
});

// DELETE /api/users/me/addresses/:id — Delete a saved address
router.delete('/me/addresses/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await query('SELECT * FROM addresses WHERE id = $1 AND user_id = $2', [id, req.user.id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ message: 'Address not found' });
    }

    const wasDefault = existing.rows[0].is_default;
    await query('DELETE FROM addresses WHERE id = $1 AND user_id = $2', [id, req.user.id]);

    // If we deleted the default, promote the most recent remaining address
    if (wasDefault) {
      const remaining = await query(
        'SELECT id FROM addresses WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1',
        [req.user.id]
      );
      if (remaining.rows.length > 0) {
        await query('UPDATE addresses SET is_default = true WHERE id = $1', [remaining.rows[0].id]);
      }
    }

    return res.json({ success: true, message: 'Address deleted' });
  } catch (error) {
    logger.error('Delete address error:', { error: error.message, stack: error.stack });
    res.status(500).json({ message: 'Failed to delete address' });
  }
});

// ============================================================================
// WISHLIST ENDPOINTS
// ============================================================================

// GET /api/users/wishlist — Get user's wishlist (role-filtered & role-priced)
router.get('/wishlist', requireAuth, async (req, res) => {
  try {
    const roleRes = await query('SELECT role FROM users WHERE id = $1', [req.user.id]);
    const viewerRole = roleRes.rows[0] ? normalizeRole(roleRes.rows[0].role) : normalizeRole(req.user.role);
    const isAdmin = isAdminRole(viewerRole);

    const result = await query(
      `SELECT p.* FROM products p
       INNER JOIN wishlist w ON p.id = w.product_id
       WHERE w.user_id = $1
       ORDER BY w.created_at DESC`,
      [req.user.id]
    );

    const filtered = result.rows.filter((p) => {
      if (isAdmin) return true;
      const aud = p.audience || 'both';
      return viewerRole === 'wholesale' ? aud !== 'retail' : aud !== 'wholesale';
    });

    return res.json(filtered.map((row) => formatProduct(row, viewerRole)));
  } catch (error) {
    logger.error('Fetch wishlist error:', { error: error.message, stack: error.stack });
    res.status(500).json({ message: 'Failed to fetch wishlist' });
  }
});

// POST /api/users/wishlist/:product_id — Add to wishlist
router.post('/wishlist/:product_id', requireAuth, async (req, res) => {
  try {
    const { product_id } = req.params;

    // Check if product exists
    const productResult = await query('SELECT id FROM products WHERE id = $1', [product_id]);
    if (productResult.rows.length === 0) {
      return res.status(404).json({ message: 'Product not found' });
    }

    // Add to wishlist
    await query(
      `INSERT INTO wishlist (user_id, product_id) VALUES ($1, $2)
       ON CONFLICT (user_id, product_id) DO NOTHING`,
      [req.user.id, product_id]
    );

    return res.status(201).json({ message: 'Added to wishlist' });
  } catch (error) {
    logger.error('Add to wishlist error:', { error: error.message, stack: error.stack });
    res.status(500).json({ message: 'Failed to add to wishlist' });
  }
});

// DELETE /api/users/wishlist/:product_id — Remove from wishlist
router.delete('/wishlist/:product_id', requireAuth, async (req, res) => {
  try {
    const { product_id } = req.params;

    await query('DELETE FROM wishlist WHERE user_id = $1 AND product_id = $2', [req.user.id, product_id]);
    return res.json({ message: 'Removed from wishlist' });
  } catch (error) {
    logger.error('Remove from wishlist error:', { error: error.message, stack: error.stack });
    res.status(500).json({ message: 'Failed to remove from wishlist' });
  }
});

// CHECK /api/users/wishlist/:product_id — Check if product in wishlist
router.get('/wishlist/check/:product_id', requireAuth, async (req, res) => {
  try {
    const { product_id } = req.params;
    const result = await query(
      'SELECT id FROM wishlist WHERE user_id = $1 AND product_id = $2',
      [req.user.id, product_id]
    );
    return res.json({ in_wishlist: result.rows.length > 0 });
  } catch (error) {
    logger.error('Check wishlist error:', { error: error.message, stack: error.stack });
    res.status(500).json({ message: 'Failed to check wishlist' });
  }
});

// ============================================================================
// ADMIN AUDIT LOG & SINGLE-USER ENDPOINTS (admin only)
// NOTE: These must be registered AFTER the /me and /wishlist routes above so
// they don't shadow the personal account endpoints (e.g. GET /users/me).
// ============================================================================

// GET /api/users/audit-logs — role change audit log (admin / super_admin)
router.get('/audit-logs', requireAdmin, async (req, res) => {
  try {
    const limit = Math.min(200, Math.max(1, parseInt(String(req.query.limit || '100'), 10) || 100));
    const result = await query(
      `SELECT al.id,
              al.actor_id,
              al.target_user_id,
              COALESCE(actor.email, al.actor_email) AS actor_email,
              COALESCE(target.email, al.target_email) AS target_email,
              al.action,
              al.old_role,
              al.new_role,
              al.reason,
              al.created_at
       FROM audit_logs al
       LEFT JOIN users actor ON actor.id = al.actor_id
       LEFT JOIN users target ON target.id = al.target_user_id
       ORDER BY al.created_at DESC
       LIMIT $1`,
      [limit]
    );
    return res.json(result.rows);
  } catch (error) {
    logger.error('Fetch audit logs error:', { error: error.message, stack: error.stack });
    res.status(500).json({ message: 'Failed to fetch audit logs' });
  }
});

// GET /api/users/:id — get single user (admin / super_admin)
router.get('/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await query(
      'SELECT id, email, first_name, last_name, phone, role, is_verified, created_at FROM users WHERE id = $1',
      [id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'User not found' });
    }
    return res.json({ ...result.rows[0], role: normalizeRole(result.rows[0].role) });
  } catch (error) {
    logger.error('Fetch user error:', { error: error.message, stack: error.stack });
    res.status(500).json({ message: 'Failed to fetch user' });
  }
});

// PUT /api/users/:id/role — promote or demote user role
// - Admin: can promote/demote ONLY between 'retail' and 'wholesale'
// - Super Admin: can promote/demote any other user across all roles
router.put('/:id/role', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { role } = roleSchema.parse(req.body);

    if (String(req.user.id) === String(id)) {
      return res.status(400).json({ message: 'You cannot change your own role' });
    }

    const existingResult = await query('SELECT id, email, role FROM users WHERE id = $1', [id]);
    if (existingResult.rows.length === 0) {
      return res.status(404).json({ message: 'User not found' });
    }

    const targetRole = normalizeRole(existingResult.rows[0].role);
    const nextRole = normalizeRole(role);
    const actorIsSuperAdmin = isSuperAdminRole(req.user.role);

    if (!actorIsSuperAdmin) {
      if (!ADMIN_MANAGEABLE_ROLES.includes(targetRole) || !ADMIN_MANAGEABLE_ROLES.includes(nextRole)) {
        return res.status(403).json({
          message: 'Admins can only promote or demote between retail and wholesale users',
        });
      }
    }

    const result = await query(
      'UPDATE users SET role = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING id, email, role, is_verified, created_at',
      [nextRole, id]
    );

    if (targetRole !== nextRole) {
      await query(
        `INSERT INTO audit_logs (actor_id, target_user_id, actor_email, target_email, action, old_role, new_role, reason)
         VALUES ($1, $2, $3, $4, 'role_change', $5, $6, $7)`,
        [
          req.user.id,
          existingResult.rows[0].id,
          req.user.email || null,
          existingResult.rows[0].email || null,
          targetRole,
          nextRole,
          typeof req.body?.reason === 'string' ? req.body.reason.slice(0, 255) : null,
        ]
      );
    }

    return res.json({ ...result.rows[0], role: normalizeRole(result.rows[0].role) });
  } catch (error) {
    logger.error('Update user role error:', { error: error.message, stack: error.stack });
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Invalid role selected', errors: error.errors });
    }
    res.status(400).json({ message: 'Failed to update user role' });
  }
});

// PUT /api/users/:id/verify — verify a user / bypass email verification (admin / super_admin)
router.put('/:id/verify', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    const existingResult = await query('SELECT id, role FROM users WHERE id = $1', [id]);
    if (existingResult.rows.length === 0) {
      return res.status(404).json({ message: 'User not found' });
    }
    if (!isSuperAdminRole(req.user.role) && isAdminRole(existingResult.rows[0].role)) {
      return res.status(403).json({ message: 'Only Super Admin can modify Admin accounts' });
    }

    const result = await query(
      'UPDATE users SET is_verified = TRUE WHERE id = $1 RETURNING id, email, role, is_verified, created_at',
      [id]
    );
    return res.json({ ...result.rows[0], role: normalizeRole(result.rows[0].role) });
  } catch (error) {
    logger.error('Verify user error:', { error: error.message, stack: error.stack });
    res.status(500).json({ message: 'Failed to verify user' });
  }
});

// DELETE /api/users/:id — delete user (admin can delete retail/wholesale; super_admin can delete any other user)
router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    // Prevent deleting yourself
    if (String(req.user.id) === String(id)) {
      return res.status(400).json({ message: 'Cannot delete your own account' });
    }

    const existingResult = await query('SELECT id, role FROM users WHERE id = $1', [id]);
    if (existingResult.rows.length === 0) {
      return res.status(404).json({ message: 'User not found' });
    }
    if (!isSuperAdminRole(req.user.role) && isAdminRole(existingResult.rows[0].role)) {
      return res.status(403).json({ message: 'Only Super Admin can delete Admin accounts' });
    }

    await query('DELETE FROM users WHERE id = $1 RETURNING id', [id]);
    return res.json({ success: true, message: 'User deleted successfully' });
  } catch (error) {
    logger.error('Delete user error:', { error: error.message, stack: error.stack });
    res.status(500).json({ message: 'Failed to delete user' });
  }
});

export default router;
