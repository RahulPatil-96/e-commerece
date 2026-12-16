import express from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { authenticateToken, requireAdmin, normalizeRole, isAdminRole } from '../middleware/auth.js';
import { SHOP_MATERIAL_OPTIONS } from '../seed.js';
import logger from '../utils/logger.js';

const router = express.Router();

const productInputSchema = z.object({
  name: z.string().trim().min(1, 'Product name is required').max(255),
  description: z.string().max(2000).optional().default(''),
  long_description: z.string().max(10000).optional().default(''),
  price: z.coerce.number().min(0, 'Price must be non-negative'),
  wholesale_price: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : v),
    z.coerce.number().min(0).nullable().optional()
  ),
  category: z.string().trim().min(1).max(100).optional().default('Notebooks'),
  audience: z.enum(['retail', 'wholesale', 'both']).optional().default('both'),
  image_url: z.string().max(2000).optional().default(''),
  gallery: z.union([z.array(z.string()), z.string()]).optional().default([]),
  stock: z.coerce.number().int().min(0).optional().default(100),
  sku: z.string().max(100).optional().default(''),
  tags: z.union([z.array(z.string()), z.string()]).optional().default([]),
  rating: z.coerce.number().min(0).max(5).optional().default(4.5),
  featured: z.coerce.boolean().optional().default(false),
  bulk_min_qty: z.coerce.number().int().min(1).optional().default(1),
  dimensions: z.string().max(100).optional().default(''),
  material: z.string().max(100).optional().default(''),
  color: z.string().max(100).optional().default(''),
  weight: z.string().max(100).optional().default(''),
  care_instructions: z.string().max(1000).optional().default(''),
  personalizable: z.coerce.boolean().optional().default(false),
  customization_price: z.coerce.number().min(0).optional().default(0),
});

async function resolveViewerRole(req) {
  if (!req.user?.id) return 'retail';
  try {
    const result = await query('SELECT role FROM users WHERE id = $1', [req.user.id]);
    if (result.rows[0]) {
      return normalizeRole(result.rows[0].role);
    }
  } catch {
    // Fall back to JWT role if lookup fails
  }
  return normalizeRole(req.user.role);
}

function tryParseJson(val) {
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function prepareJson(val) {
  if (Array.isArray(val)) return JSON.stringify(val);
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) return JSON.stringify(parsed);
    } catch {
      // Not JSON string
    }
    return JSON.stringify(val ? [val] : []);
  }
  return '[]';
}

export function formatProduct(row, viewerRole = 'admin') {
  if (!row) return null;
  const base = {
    ...row,
    price: Number(row.price),
    wholesale_price: row.wholesale_price !== null && row.wholesale_price !== undefined ? Number(row.wholesale_price) : null,
    rating: row.rating ? Number(row.rating) : 4.5,
    customization_price: row.customization_price ? Number(row.customization_price) : 0,
    stock: Number(row.stock || 0),
    bulk_min_qty: Number(row.bulk_min_qty || 1),
    gallery: tryParseJson(row.gallery),
    tags: tryParseJson(row.tags),
  };

  if (isAdminRole(viewerRole)) {
    return base;
  }

  if (viewerRole === 'wholesale') {
    const wholesalePrice = base.wholesale_price !== null ? base.wholesale_price : base.price;
    return {
      ...base,
      price: wholesalePrice,
      wholesale_price: wholesalePrice,
    };
  }

  // Retail user or guest: only expose retail price
  return {
    ...base,
    wholesale_price: null,
    bulk_min_qty: 1,
  };
}

async function generateUniqueSlug(name, excludeId = null) {
  const baseSlug = (name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'product';
  let candidateSlug = baseSlug;
  let counter = 1;

  while (true) {
    const existing = excludeId
      ? await query('SELECT id FROM products WHERE slug = $1 AND id != $2', [candidateSlug, excludeId])
      : await query('SELECT id FROM products WHERE slug = $1', [candidateSlug]);

    if (existing.rows.length === 0) {
      return candidateSlug;
    }
    candidateSlug = `${baseSlug}-${counter++}`;
  }
}

// GET /api/products
router.get('/', authenticateToken, async (req, res) => {
  try {
    const viewerRole = await resolveViewerRole(req);
    const isAdmin = isAdminRole(viewerRole);
    const {
      category,
      audience,
      sort,
      search,
      minPrice,
      maxPrice,
      materials,
      colors,
      limit: queryLimit,
      page: queryPage,
    } = req.query;
    const limit = Math.min(200, Math.max(1, parseInt(String(queryLimit || '200'), 10) || 200));
    const page = Math.max(1, parseInt(String(queryPage || '1'), 10) || 1);
    const offset = (page - 1) * limit;

    let countSql = 'SELECT COUNT(*) FROM products WHERE 1=1';
    let sql = 'SELECT * FROM products WHERE 1=1';
    const params = [];
    const countParams = [];

    if (category && category !== 'All') {
      params.push(category);
      countParams.push(category);
      sql += ` AND LOWER(category) = LOWER($${params.length})`;
      countSql += ` AND LOWER(category) = LOWER($${countParams.length})`;
    }

    // Enforce audience visibility strictly by role for retail & wholesale users;
    // only admin / super_admin can inspect arbitrary audiences.
    const effectiveAudience = isAdmin
      ? (audience || null)
      : (viewerRole === 'wholesale' ? 'wholesale' : 'retail');

    if (effectiveAudience) {
      params.push(effectiveAudience);
      countParams.push(effectiveAudience);
      sql += ` AND (audience = $${params.length} OR audience = 'both')`;
      countSql += ` AND (audience = $${countParams.length} OR audience = 'both')`;
    }

    const priceExpr = viewerRole === 'wholesale' ? 'COALESCE(wholesale_price, price)' : 'price';

    if (minPrice !== undefined && minPrice !== '' && !Number.isNaN(Number(minPrice))) {
      const minVal = Number(minPrice);
      params.push(minVal);
      countParams.push(minVal);
      sql += ` AND ${priceExpr} >= $${params.length}`;
      countSql += ` AND ${priceExpr} >= $${countParams.length}`;
    }

    if (maxPrice !== undefined && maxPrice !== '' && !Number.isNaN(Number(maxPrice))) {
      const maxVal = Number(maxPrice);
      params.push(maxVal);
      countParams.push(maxVal);
      sql += ` AND ${priceExpr} <= $${params.length}`;
      countSql += ` AND ${priceExpr} <= $${countParams.length}`;
    }

    if (materials) {
      const labels = String(materials)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (labels.length > 0) {
        const keywords = new Set();
        labels.forEach((label) => {
          const opt = SHOP_MATERIAL_OPTIONS.find((m) => m.label.toLowerCase() === label.toLowerCase());
          if (opt) {
            opt.match.forEach((kw) => keywords.add(kw.toLowerCase()));
          } else {
            keywords.add(label.toLowerCase());
          }
        });
        const patterns = Array.from(keywords).map((k) => `%${k}%`);
        if (patterns.length > 0) {
          params.push(patterns);
          countParams.push(patterns);
          sql += ` AND LOWER(coalesce(material, '')) LIKE ANY($${params.length}::text[])`;
          countSql += ` AND LOWER(coalesce(material, '')) LIKE ANY($${countParams.length}::text[])`;
        }
      }
    }

    if (colors) {
      const colorList = String(colors)
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      if (colorList.length > 0) {
        params.push(colorList);
        countParams.push(colorList);
        sql += ` AND LOWER(coalesce(color, '')) = ANY($${params.length}::text[])`;
        countSql += ` AND LOWER(coalesce(color, '')) = ANY($${countParams.length}::text[])`;
      }
    }

    if (search) {
      params.push(search);
      countParams.push(search);
      sql += ` AND (to_tsvector('english', coalesce(name, '') || ' ' || coalesce(description, '') || ' ' || coalesce(tags::text, '')) @@ plainto_tsquery('english', $${params.length}) OR name ILIKE '%' || $${params.length} || '%')`;
      countSql += ` AND (to_tsvector('english', coalesce(name, '') || ' ' || coalesce(description, '') || ' ' || coalesce(tags::text, '')) @@ plainto_tsquery('english', $${countParams.length}) OR name ILIKE '%' || $${countParams.length} || '%')`;
    }

    if (sort === 'price-low') {
      sql += ` ORDER BY ${priceExpr} ASC`;
    } else if (sort === 'price-high') {
      sql += ` ORDER BY ${priceExpr} DESC`;
    } else if (sort === 'rating') {
      sql += ' ORDER BY rating DESC';
    } else if (sort === 'featured') {
      sql += ' ORDER BY featured DESC, created_at DESC';
    } else {
      sql += ' ORDER BY created_at DESC';
    }

    params.push(limit);
    sql += ` LIMIT $${params.length}`;
    params.push(offset);
    sql += ` OFFSET $${params.length}`;

    const [countResult, dataResult] = await Promise.all([
      query(countSql, countParams),
      query(sql, params),
    ]);

    const total = parseInt(countResult.rows[0].count, 10);
    const totalPages = Math.ceil(total / limit);

    return res.json({
      products: dataResult.rows.map((row) => formatProduct(row, viewerRole)),
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
      },
    });
  } catch (error) {
    logger.error('Fetch products error:', { error: error.message, stack: error.stack });
    res.status(500).json({ message: 'Failed to fetch products' });
  }
});

// GET /api/products/:id
router.get('/:id', authenticateToken, async (req, res) => {
  try {
    const viewerRole = await resolveViewerRole(req);
    const isAdmin = isAdminRole(viewerRole);
    const { id } = req.params;
    const isNumeric = /^\d+$/.test(id);
    const sql = isNumeric
      ? 'SELECT * FROM products WHERE id = $1 OR slug = $2'
      : 'SELECT * FROM products WHERE slug = $1';
    const queryParams = isNumeric ? [parseInt(id, 10), id] : [id];
    const result = await query(sql, queryParams);
    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Product not found' });
    }
    const product = result.rows[0];
    const aud = product.audience || 'both';
    if (!isAdmin) {
      if (viewerRole === 'wholesale' && aud === 'retail') {
        return res.status(404).json({ message: 'Product not found' });
      }
      if (viewerRole !== 'wholesale' && aud === 'wholesale') {
        return res.status(404).json({ message: 'Product not found' });
      }
    }
    return res.json(formatProduct(product, viewerRole));
  } catch (error) {
    logger.error('Fetch product detail error:', { error: error.message, stack: error.stack });
    res.status(500).json({ message: 'Failed to fetch product' });
  }
});

// POST /api/products (admin only)
router.post('/', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const p = productInputSchema.parse(req.body);
    const slug = await generateUniqueSlug(p.name);

    const sql = `
      INSERT INTO products (
        name, slug, description, long_description, price, wholesale_price, category, audience, image_url, gallery, stock, sku, tags, rating, featured, bulk_min_qty, dimensions, material, color, weight, care_instructions, personalizable, customization_price
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23
      ) RETURNING *`;
    const values = [
      p.name,
      slug,
      p.description,
      p.long_description,
      p.price,
      p.wholesale_price ?? null,
      p.category,
      p.audience,
      p.image_url,
      prepareJson(p.gallery),
      p.stock,
      p.sku,
      prepareJson(p.tags),
      p.rating,
      p.featured,
      Math.max(1, p.bulk_min_qty),
      p.dimensions,
      p.material,
      p.color,
      p.weight,
      p.care_instructions,
      p.personalizable,
      p.customization_price,
    ];
    const result = await query(sql, values);
    return res.json(formatProduct(result.rows[0]));
  } catch (error) {
    logger.error('Create product error:', { error: error.message, stack: error.stack });
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: error.errors[0]?.message || 'Invalid product payload', errors: error.errors });
    }
    res.status(500).json({ message: 'Failed to create product' });
  }
});

// PUT /api/products/:id (admin only)
router.put('/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const p = productInputSchema.parse(req.body);
    const isNumeric = /^\d+$/.test(id);
    const numId = isNumeric ? parseInt(id, 10) : id;
    const slug = await generateUniqueSlug(p.name, isNumeric ? numId : null);

    const sql = `
      UPDATE products SET
        name = $1,
        slug = $2,
        description = $3,
        long_description = $4,
        price = $5,
        wholesale_price = $6,
        category = $7,
        audience = $8,
        image_url = $9,
        gallery = $10,
        stock = $11,
        sku = $12,
        tags = $13,
        featured = $14,
        bulk_min_qty = $15,
        dimensions = $16,
        material = $17,
        color = $18,
        weight = $19,
        care_instructions = $20,
        personalizable = $21,
        customization_price = $22,
        updated_at = CURRENT_TIMESTAMP
      WHERE ${isNumeric ? 'id = $23' : 'slug = $23'} RETURNING *`;

    const values = [
      p.name,
      slug,
      p.description,
      p.long_description,
      p.price,
      p.wholesale_price ?? null,
      p.category,
      p.audience,
      p.image_url,
      prepareJson(p.gallery),
      p.stock,
      p.sku,
      prepareJson(p.tags),
      p.featured,
      Math.max(1, p.bulk_min_qty),
      p.dimensions,
      p.material,
      p.color,
      p.weight,
      p.care_instructions,
      p.personalizable,
      p.customization_price,
      numId,
    ];

    const result = await query(sql, values);
    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Product not found' });
    }
    return res.json(formatProduct(result.rows[0]));
  } catch (error) {
    logger.error('Update product error:', { error: error.message, stack: error.stack });
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: error.errors[0]?.message || 'Invalid product payload', errors: error.errors });
    }
    res.status(500).json({ message: 'Failed to update product' });
  }
});

// DELETE /api/products/:id (admin only)
router.delete('/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const isNumeric = /^\d+$/.test(id);
    const sql = isNumeric ? 'DELETE FROM products WHERE id = $1' : 'DELETE FROM products WHERE slug = $1';
    await query(sql, [isNumeric ? parseInt(id, 10) : id]);
    return res.json({ success: true, message: 'Product deleted' });
  } catch (error) {
    logger.error('Delete product error:', { error: error.message, stack: error.stack });
    res.status(500).json({ message: 'Failed to delete product' });
  }
});

export default router;
