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
  // Basic CSP — allow self, ImageKit, Unsplash product imagery, and Leaflet map tiles
  res.set(
    'Content-Security-Policy',
    "default-src 'self'; " +
    "script-src 'self' 'unsafe-inline'; " +
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
    "img-src 'self' data: blob: https://ik.imagekit.io https://images.unsplash.com https://*.basemaps.cartocdn.com https://*.tile.openstreetmap.org https://*.tile.openstreetmap.fr; " +
    "connect-src 'self' https://*.basemaps.cartocdn.com https://*.tile.openstreetmap.org https://*.tile.openstreetmap.fr; " +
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
// Cache product and category endpoints. The ETag is derived from a content
  // hash of the response body so it stays stable across requests with the same
  // data (proper HTTP caching), instead of changing every single request.
  if (req.method === 'GET' && (req.path.startsWith('/products') || req.path.startsWith('/categories'))) {
    res.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=60');
    const originalJson = res.json.bind(res);
    res.json = (body) => {
      const etag = `"${crypto.createHash('sha1').update(JSON.stringify(body)).digest('hex')}"`;
      res.set('ETag', etag);
      return originalJson(body);
    };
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

app.use('/api/auth', authLimiter);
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
  customSiteTitle: 'Swipe Stationery API Docs',
  swaggerOptions: {
    persistAuthorization: true,
    displayRequestDuration: true,
  },
}));

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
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

// Global Error Handler
app.use((err, req, res, next) => {
  logger.error('Unhandled Server Error:', { error: err.message, stack: err.stack });
  res.status(err.status || 500).json({ message: err.message || 'Internal Server Error' });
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

    await initDb();
    // Run 'npm run seed' once manually to populate admin user, categories and
    // site content. Removed from auto-start to avoid DDL overhead on every restart.

    // Start the HTTP server now that the DB is ready.
    app.listen(PORT, () => {
      logger.info(`Swipe API server running on http://localhost:${PORT}`);
      console.log(`✅ Swipe API server listening on port ${PORT}`);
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
