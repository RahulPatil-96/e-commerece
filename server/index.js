import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import path from 'path';
import rateLimit from 'express-rate-limit';
import passport from 'passport';
import swaggerUi from 'swagger-ui-express';
import { swaggerSpec } from './swagger.js';
import { initDb } from './db.js';
import authRouter from './routes/auth.js';
import productsRouter from './routes/products.js';
import ordersRouter from './routes/orders.js';
import inquiriesRouter from './routes/inquiries.js';
import newsletterRouter from './routes/newsletter.js';
// Razorpay payments router commented out — only Cash on Delivery is active
// import paymentsRouter from './routes/payments.js';
import usersRouter from './routes/users.js';
import customizationRulesRouter from './routes/customization-rules.js';
import categoriesRouter from './routes/categories.js';
import siteContentRouter from './routes/site-content.js';
import reviewsRouter from './routes/reviews.js';
import couponsRouter from './routes/coupons.js';
import reportsRouter from './routes/reports.js';
import uploadRouter from './routes/upload.js';
import logger from './utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '.env') });
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const app = express();
const PORT = process.env.PORT || 5000;

// Enable trust proxy for production reverse proxies (Render, Vercel, Railway, Heroku, Cloudflare)
app.set('trust proxy', 1);

// CORS configuration - restrict to specific origins
const allowedOrigins = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(',').map(s => s.trim())
  : ['http://localhost:5173', 'http://localhost:5000', 'https://e-commerece-rwnh.onrender.com'];

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (mobile apps, curl, etc.) or wildcard * or matching origin
    const isWildcard = allowedOrigins.includes('*') && process.env.NODE_ENV !== 'production';
    if (!origin || isWildcard || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error(`Origin ${origin} not allowed by CORS`));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  maxAge: 86400, // 24 hours
}));

// Capture raw body for webhook signature verification BEFORE parsing JSON.
// Includes a size cap so a malicious client cannot buffer unbounded data in memory.
const MAX_WEBHOOK_BODY_BYTES = 1024 * 1024; // 1 MB
app.use((req, res, next) => {
  if (req.path === '/api/payments/webhook') {
    let rawBody = '';
    let size = 0;
    let aborted = false;
    req.on('data', chunk => {
      if (aborted) return;
      size += chunk.length;
      if (size > MAX_WEBHOOK_BODY_BYTES) {
        aborted = true;
        res.status(413).json({ message: 'Request body too large' });
        req.destroy();
        return;
      }
      rawBody += chunk.toString('utf8');
    });
    req.on('end', () => {
      if (aborted) return;
      req.rawBody = rawBody;
      next();
    });
  } else {
    next();
  }
});

app.use(express.json());

// Initialize Passport for Google OAuth
app.use(passport.initialize());

// Security headers — equivalent to helmet() without the extra dependency.
// Applied to every response before routing.
app.use((req, res, next) => {
  // Prevent MIME sniffing
  res.set('X-Content-Type-Options', 'nosniff');
  // Deny framing (clickjacking protection)
  res.set('X-Frame-Options', 'DENY');
  // Legacy XSS filter (belt-and-suspenders)
  res.set('X-XSS-Protection', '1; mode=block');
  // Don't send referrer on downgrade; send origin on same-origin
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  // Restrict powerful browser features
  res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), interest-cohort=()');
  // Force HTTPS for 1 year (enable once you have a stable domain + cert)
  if (process.env.NODE_ENV === 'production') {
    res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  // Basic CSP — allow self, ImageKit (images & video), Unsplash product imagery, and Leaflet map tiles
  res.set(
    'Content-Security-Policy',
    "default-src 'self'; " +
    "script-src 'self' 'unsafe-inline'; " +
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
    "img-src 'self' data: blob: https://ik.imagekit.io https://images.unsplash.com https://*.basemaps.cartocdn.com https://*.tile.openstreetmap.org https://*.tile.openstreetmap.fr; " +
    "media-src 'self' data: blob: https:; " +
    "connect-src 'self' https://upload.imagekit.io https://*.basemaps.cartocdn.com https://*.tile.openstreetmap.org https://*.tile.openstreetmap.fr; " +
    "font-src 'self' data: https://fonts.gstatic.com;"
  );
  next();
});

// Request logger with Winston
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.info(`${req.method} ${req.originalUrl} ${res.statusCode} ${duration}ms`, {
      method: req.method,
      url: req.originalUrl,
      status: res.statusCode,
      duration,
      ip: req.ip,
      userAgent: req.get('user-agent') || 'unknown',
    });
  });
  next();
});

// Cache control middleware for API responses
app.use('/api', (req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('X-Frame-Options', 'DENY');
  res.set('X-XSS-Protection', '1; mode=block');
// Cache public category & site-content endpoints; product responses vary by user role so keep them private.
  if (req.method === 'GET' && (req.path.startsWith('/categories') || req.path.startsWith('/site-content'))) {
    res.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=60');
    const originalJson = res.json.bind(res);
    res.json = (body) => {
      const etag = `"${crypto.createHash('sha1').update(JSON.stringify(body)).digest('hex')}"`;
      res.set('ETag', etag);
      return originalJson(body);
    };
  } else if (req.method === 'GET' && req.path.startsWith('/products')) {
    res.set('Cache-Control', 'private, no-cache, must-revalidate');
    res.set('Vary', 'Authorization');
  } else if (req.method === 'GET') {
    res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
  }
  next();
});

const isLocalhostRequest = (req) => {
  const ip = req.ip || req.socket?.remoteAddress || '';
  const host = req.hostname || req.headers.host || '';
  return (
    ip === '127.0.0.1' ||
    ip === '::1' ||
    ip === '::ffff:127.0.0.1' ||
    ip.includes('127.0.0.1') ||
    host.startsWith('localhost') ||
    host.startsWith('127.0.0.1')
  );
};

// Rate limits — raised from the more aggressive defaults so legitimate users
// behind shared IPs (office/NAT) are not blocked on a public storefront.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  skip: isLocalhostRequest,
  message: { message: 'Too many auth requests, please try again later.' },
});

const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,
  skip: isLocalhostRequest,
  message: { message: 'Too many requests, please try again later.' },
});

const strictAbuseLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: isLocalhostRequest,
  message: { message: 'Too many attempts. Please wait a few minutes and try again.' },
});

app.use('/api/auth/login', strictAbuseLimiter);
app.use('/api/auth/register', strictAbuseLimiter);
app.use('/api/auth/forgot-password', strictAbuseLimiter);
app.use('/api/auth', authLimiter);
app.post('/api/inquiries', strictAbuseLimiter);
app.post('/api/newsletter', strictAbuseLimiter);
app.use('/api/inquiries', generalLimiter);
app.use('/api/newsletter', generalLimiter);
// app.use('/api/payments', generalLimiter);
app.use('/api/products', generalLimiter);
app.use('/api/categories', generalLimiter);
app.use('/api/customization-rules', generalLimiter);
app.use('/api/site-content', generalLimiter);
app.use('/api/users', generalLimiter);
app.use('/api/orders', generalLimiter);
app.use('/api/reviews', generalLimiter);
app.use('/api/coupons', generalLimiter);

// API Routes
app.use('/api/auth', authRouter);
app.use('/api/products', productsRouter);
app.use('/api/orders', ordersRouter);
app.use('/api/inquiries', inquiriesRouter);
app.use('/api/newsletter', newsletterRouter);
// Razorpay payments route commented out — only Cash on Delivery is active
// app.use('/api/payments', paymentsRouter);
app.use('/api/users', usersRouter);
app.use('/api/customization-rules', customizationRulesRouter);
app.use('/api/categories', categoriesRouter);
app.use('/api/site-content', siteContentRouter);
app.use('/api/reviews', reviewsRouter);
app.use('/api/coupons', couponsRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/upload', uploadRouter);

// Swagger / OpenAPI documentation
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
  customSiteTitle: 'Swipe4Gift API Docs',
  swaggerOptions: {
    persistAuthorization: true,
    displayRequestDuration: true,
  },
}));

// Structured health check endpoint (DB connectivity + non-secret service readiness)
app.get('/api/health', async (req, res) => {
  const startedAt = Date.now();
  let dbStatus = 'up';
  let dbLatencyMs = null;
  try {
    const { query } = await import('./db.js');
    await query('SELECT 1');
    dbLatencyMs = Date.now() - startedAt;
  } catch (err) {
    dbStatus = 'down';
    logger.error('Health check DB probe failed:', { error: err.message });
  }

  const services = {
    database: { status: dbStatus, latencyMs: dbLatencyMs },
    smtp: { configured: Boolean(process.env.SMTP_HOST && process.env.SMTP_USER) },
    imagekit: { configured: Boolean(process.env.IMAGEKIT_PUBLIC_KEY && process.env.IMAGEKIT_PRIVATE_KEY && process.env.IMAGEKIT_URL_ENDPOINT) },
    googleOAuth: { configured: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) },
  };

  res.status(dbStatus === 'up' ? 200 : 503).json({
    status: dbStatus === 'up' ? 'ok' : 'degraded',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    services,
  });
});

// Dynamic XML sitemap for SEO (static routes + public categories + retail/shared products)
app.get('/sitemap.xml', async (req, res) => {
  const siteUrl = (process.env.FRONTEND_URL || 'https://swipe4gift.com').replace(/\/+$/, '');
  const escapeXml = (str) => String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

  const staticUrls = [
    { loc: `${siteUrl}/`, changefreq: 'weekly', priority: '1.0' },
    { loc: `${siteUrl}/shop`, changefreq: 'daily', priority: '0.9' },
    { loc: `${siteUrl}/b2b`, changefreq: 'monthly', priority: '0.8' },
    { loc: `${siteUrl}/gift-builder`, changefreq: 'weekly', priority: '0.8' },
    { loc: `${siteUrl}/about`, changefreq: 'monthly', priority: '0.6' },
    { loc: `${siteUrl}/shipping`, changefreq: 'monthly', priority: '0.4' },
    { loc: `${siteUrl}/privacy-policy`, changefreq: 'yearly', priority: '0.3' },
    { loc: `${siteUrl}/terms`, changefreq: 'yearly', priority: '0.3' },
  ];

  try {
    const { query } = await import('./db.js');
    const [catResult, prodResult] = await Promise.all([
      query('SELECT name, updated_at FROM categories ORDER BY display_order ASC'),
      query("SELECT id, updated_at FROM products WHERE audience IN ('retail', 'both') ORDER BY updated_at DESC LIMIT 500"),
    ]);

    const categoryUrls = catResult.rows.map((c) => ({
      loc: `${siteUrl}/shop?category=${encodeURIComponent(c.name)}`,
      changefreq: 'daily',
      priority: '0.8',
      lastmod: c.updated_at ? new Date(c.updated_at).toISOString().slice(0, 10) : undefined,
    }));

    const productUrls = prodResult.rows.map((p) => ({
      loc: `${siteUrl}/product/${p.id}`,
      changefreq: 'weekly',
      priority: '0.7',
      lastmod: p.updated_at ? new Date(p.updated_at).toISOString().slice(0, 10) : undefined,
    }));

    const allUrls = [...staticUrls, ...categoryUrls, ...productUrls];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${allUrls
      .map(
        (u) =>
          `  <url>\n    <loc>${escapeXml(u.loc)}</loc>${u.lastmod ? `\n    <lastmod>${u.lastmod}</lastmod>` : ''}\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
      )
      .join('\n')}\n</urlset>`;

    res.set('Content-Type', 'application/xml; charset=utf-8');
    res.set('Cache-Control', 'public, max-age=1800');
    return res.send(xml);
  } catch (err) {
    logger.warn('Dynamic sitemap fallback:', { error: err.message });
    return res.sendFile(path.join(__dirname, '..', 'public', 'sitemap.xml'));
  }
});

// Serve frontend assets in production when available
const staticPath = path.join(__dirname, '..', 'dist');

app.use(express.static(staticPath));

// Default 404 handler for API routes
app.use('/api/*', (req, res) => {
  res.status(404).json({ message: 'API Endpoint Not Found' });
});

// Serve frontend fallback for client-side routing
app.use((req, res, next) => {
  if (req.path.startsWith('/api')) {
    return next();
  }
  res.sendFile(path.join(staticPath, 'index.html'));
});

// Global Error Handler — never expose raw error messages or stack traces in production
app.use((err, req, res, next) => {
  const status = err.status || 500;
  logger.error('Unhandled Server Error:', { error: err.message, stack: err.stack });
  const message = process.env.NODE_ENV === 'production' && status >= 500
    ? 'Internal Server Error'
    : (err.message || 'Internal Server Error');
  res.status(status).json({ message });
});

// Periodic cleanup of expired/used password reset & OTP verification rows so
// they don't accumulate forever.
const CLEANUP_INTERVAL_MS = 6 * 60 * 60 * 1000; // every 6 hours
async function cleanupExpiredAuthRows() {
  try {
    const { query } = await import('./db.js');
    await query("DELETE FROM password_resets WHERE used = true OR expires_at < CURRENT_TIMESTAMP");
    await query("DELETE FROM email_verifications WHERE used = true OR expires_at < CURRENT_TIMESTAMP");
    logger.info('Auth cleanup: pruned expired/used password resets & OTP rows');
  } catch (error) {
    logger.warn('Auth cleanup failed:', { error: error.message });
  }
}

// Start Server & Init Database
async function startServer() {
  try {
    // Validate all required environment variables
    const requiredEnvVars = ['JWT_SECRET', 'DATABASE_URL'];
    const missingVars = requiredEnvVars.filter(varName => !process.env[varName]);

    if (missingVars.length > 0) {
      throw new Error(
        `CRITICAL: Missing required environment variables: ${missingVars.join(', ')}. ` +
        `Please configure them in .env or as system environment variables.`
      );
    }

    // Warn if optional but recommended env vars are missing
    const recommendedVars = [/* 'RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', */ 'SMTP_HOST', 'SMTP_USER', 'IMAGEKIT_PUBLIC_KEY', 'IMAGEKIT_PRIVATE_KEY', 'IMAGEKIT_URL_ENDPOINT'];
    const missingRecommended = recommendedVars.filter(varName => !process.env[varName]);
    if (missingRecommended.length > 0) {
      logger.warn(`Missing optional environment variables: ${missingRecommended.join(', ')}. Some features may not work.`);
    }

    if (process.env.SKIP_SCHEMA_INIT !== 'true') {
      await initDb();
    } else {
      logger.info('SKIP_SCHEMA_INIT=true — skipping startup schema DDL');
    }
    // Run 'npm run seed' once manually to populate admin user, categories and
    // site content. Removed from auto-start to avoid DDL overhead on every restart.

    // Start the HTTP server now that the DB is ready.
    app.listen(PORT, () => {
      logger.info(`Swipe4Gift API server running on http://localhost:${PORT}`);
      console.log(`✅ Swipe4Gift API server listening on port ${PORT}`);
    });

    // Run auth cleanup periodically (first run shortly after startup).
    setTimeout(cleanupExpiredAuthRows, 60 * 1000);
    setInterval(cleanupExpiredAuthRows, CLEANUP_INTERVAL_MS);
  } catch (err) {
    logger.error('Failed to start server:', { error: err.message });
    process.exit(1);
  }
}

startServer();
