import express from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { authenticateToken, requireAdmin, normalizeRole, isAdminRole } from '../middleware/auth.js';
import { sendEmail } from '../utils/email.js';
import logger from '../utils/logger.js';

const router = express.Router();

function formatInquiry(row) {
  if (!row) return null;
  return {
    ...row,
    matched_user_role: row.matched_user_role ? normalizeRole(row.matched_user_role) : null,
    created_date: row.created_at || new Date().toISOString(),
  };
}

const inquiryFilterSchema = z.object({ status: z.string().optional() });
const inquirySchema = z.object({
  company_name: z.string().trim().min(1).max(255),
  contact_name: z.string().trim().min(1).max(255),
  email: z.string().trim().email().max(255),
  phone: z.string().trim().min(6).max(50),
  gst_number: z.string().trim().max(100).optional(),
  products: z.string().trim().max(500).optional(),
  quantity: z.string().trim().max(100).optional(),
  message: z.string().trim().max(2000).optional(),
  website: z.string().optional(), // honeypot anti-bot field
});
const inquiryStatusSchema = z.object({ status: z.enum(['new', 'contacted', 'quoted', 'approved', 'closed']) });

// GET /api/inquiries — ADMIN ONLY
router.get('/', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { status } = inquiryFilterSchema.parse(req.query);

    let sql = `
      SELECT i.*, u.id AS matched_user_id, u.role AS matched_user_role
      FROM b2b_inquiries i
      LEFT JOIN users u ON LOWER(u.email) = LOWER(i.email)
    `;
    const params = [];
    if (status) {
      params.push(status);
      sql += ' WHERE i.status = $1';
    }
    sql += ' ORDER BY i.created_at DESC';
    const result = await query(sql, params);
    return res.json(result.rows.map(formatInquiry));
  } catch (error) {
    logger.error('Fetch inquiries error:', { error: error.message, stack: error.stack });
    res.status(500).json({ message: 'Failed to fetch B2B inquiries' });
  }
});

// POST /api/inquiries
router.post('/', async (req, res) => {
  try {
    const payload = inquirySchema.parse(req.body);
    // Honeypot anti-spam trap: silently accept without persisting if bot fills hidden field
    if (payload.website && payload.website.trim().length > 0) {
      return res.status(201).json({ success: true });
    }

    const sql = `
      INSERT INTO b2b_inquiries (
        company_name, contact_name, email, phone, gst_number, products, quantity, message, status
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9
      ) RETURNING *`;
    const values = [
      payload.company_name,
      payload.contact_name,
      payload.email,
      payload.phone,
      payload.gst_number || '',
      payload.products || '',
      payload.quantity || '',
      payload.message || '',
      'new',
    ];
    const result = await query(sql, values);
    const inquiry = formatInquiry(result.rows[0]);

    // Send notification email to admin
    const adminEmail = process.env.ADMIN_EMAIL || 'admin@swipe.com';
    const inquiryUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/admin?tab=inquiries`;
    
    try {
      await sendEmail({
        to: adminEmail,
        subject: `New B2B Inquiry from ${payload.company_name}`,
        text: `Company: ${payload.company_name}\nContact: ${payload.contact_name}\nEmail: ${payload.email}\nPhone: ${payload.phone}\nGST: ${payload.gst_number}\nProducts: ${payload.products}\nQuantity: ${payload.quantity}\nMessage: ${payload.message}`,
        html: `
          <h2>New B2B Inquiry</h2>
          <p><strong>Company:</strong> ${payload.company_name}</p>
          <p><strong>Contact:</strong> ${payload.contact_name}</p>
          <p><strong>Email:</strong> ${payload.email}</p>
          <p><strong>Phone:</strong> ${payload.phone}</p>
          <p><strong>GST Number:</strong> ${payload.gst_number || 'Not provided'}</p>
          <p><strong>Products Interested:</strong> ${payload.products || 'Not specified'}</p>
          <p><strong>Quantity:</strong> ${payload.quantity || 'Not specified'}</p>
          <p><strong>Message:</strong> ${payload.message || 'No message'}</p>
          <p><a href="${inquiryUrl}">View in Admin Dashboard</a></p>
        `,
      });
    } catch (emailError) {
      logger.warn('Failed to send B2B inquiry notification email:', { error: emailError.message });
    }

    return res.status(201).json(inquiry);
  } catch (error) {
    logger.error('Create inquiry error:', { error: error.message, stack: error.stack });
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: error.errors[0]?.message || 'Invalid inquiry submission' });
    }
    res.status(400).json({ message: 'Failed to submit B2B inquiry' });
  }
});

// PUT /api/inquiries/:id — ADMIN ONLY
router.put('/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { status } = inquiryStatusSchema.parse(req.body);
    const { id } = req.params;

    const result = await query(
      'UPDATE b2b_inquiries SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *',
      [status, id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Inquiry not found' });
    }
    return res.json(formatInquiry(result.rows[0]));
  } catch (error) {
    logger.error('Update inquiry error:', { error: error.message, stack: error.stack });
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Invalid inquiry status' });
    }
    res.status(400).json({ message: 'Failed to update inquiry' });
  }
});

// POST /api/inquiries/:id/promote-wholesale — Approve B2B inquiry & promote matching user to wholesale
router.post('/:id/promote-wholesale', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    const inquiryResult = await query('SELECT * FROM b2b_inquiries WHERE id = $1', [id]);
    if (inquiryResult.rows.length === 0) {
      return res.status(404).json({ message: 'Inquiry not found' });
    }
    const inquiry = inquiryResult.rows[0];

    const userResult = await query(
      'SELECT id, email, role, is_verified FROM users WHERE LOWER(email) = LOWER($1)',
      [inquiry.email]
    );
    if (userResult.rows.length === 0) {
      return res.status(404).json({
        message: `No registered account found for ${inquiry.email}. Ask the client to register first, or create their wholesale account in Users.`,
      });
    }

    const targetUser = userResult.rows[0];
    const oldRole = normalizeRole(targetUser.role);

    if (isAdminRole(oldRole)) {
      return res.status(403).json({
        message: 'Cannot modify Admin or Super Admin roles from a B2B inquiry.',
      });
    }

    let updatedUser = { ...targetUser, role: oldRole };
    if (oldRole !== 'wholesale') {
      const userUpdate = await query(
        'UPDATE users SET role = $1, is_verified = TRUE, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING id, email, role, is_verified',
        ['wholesale', targetUser.id]
      );
      updatedUser = { ...userUpdate.rows[0], role: normalizeRole(userUpdate.rows[0].role) };

      await query(
        `INSERT INTO audit_logs (actor_id, target_user_id, actor_email, target_email, action, old_role, new_role, reason)
         VALUES ($1, $2, $3, $4, 'role_change', $5, 'wholesale', $6)`,
        [
          req.user.id,
          targetUser.id,
          req.user.email || null,
          targetUser.email,
          oldRole,
          `Approved B2B inquiry #${inquiry.id} (${inquiry.company_name})`,
        ]
      );
    }

    const nextStatus = inquiry.status === 'closed' ? 'closed' : 'approved';
    const updatedInquiryResult = await query(
      'UPDATE b2b_inquiries SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *',
      [nextStatus, id]
    );

    return res.json({
      inquiry: {
        ...formatInquiry(updatedInquiryResult.rows[0]),
        matched_user_id: updatedUser.id,
        matched_user_role: updatedUser.role,
      },
      user: updatedUser,
      alreadyWholesale: oldRole === 'wholesale',
    });
  } catch (error) {
    logger.error('Promote wholesale from inquiry error:', { error: error.message, stack: error.stack });
    res.status(500).json({ message: 'Failed to upgrade account to wholesale' });
  }
});

export default router;
