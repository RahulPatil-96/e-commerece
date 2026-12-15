import express from 'express';
// Razorpay integration commented out — only Cash on Delivery is active
// import Razorpay from 'razorpay';
// import logger from '../utils/logger.js';
// import { authenticateToken, requireAuth } from '../middleware/auth.js';

const router = express.Router();

/* Razorpay client initialization commented out
const razorpayKeyId = process.env.RAZORPAY_KEY_ID;
const razorpayKeySecret = process.env.RAZORPAY_KEY_SECRET;
let razorpayClient = null;

if (razorpayKeyId && razorpayKeySecret) {
  razorpayClient = new Razorpay({
    key_id: razorpayKeyId,
    key_secret: razorpayKeySecret,
  });
}
*/

export function buildRazorpayOrderPayload({ amount, currency = 'inr', order_id, metadata = {} }) {
  return {
    amount: Math.round(amount * 100),
    currency,
    receipt: order_id || undefined,
    notes: {
      order_id: order_id || '',
      ...metadata,
    },
  };
}

/* Razorpay routes commented out — only Cash on Delivery is active
// POST /api/payments/create-payment-intent
router.post('/create-payment-intent', authenticateToken, requireAuth, async (req, res) => {
  try {
    if (!razorpayClient) {
      return res.status(503).json({ message: 'Payment service is not configured. Please set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.' });
    }

    const { amount, currency = 'inr', order_id, metadata = {} } = req.body;

    if (!amount || amount <= 0) {
      return res.status(400).json({ message: 'Invalid payment amount' });
    }

    const orderPayload = buildRazorpayOrderPayload({ amount, currency, order_id, metadata });
    const order = await razorpayClient.orders.create(orderPayload);

    logger.info('Razorpay order created:', { id: order.id, amount, currency });

    return res.json({
      clientSecret: '',
      paymentIntentId: order.id,
      amount: order.amount / 100,
      currency: order.currency,
      orderId: order.id,
      keyId: razorpayKeyId,
    });
  } catch (error) {
    logger.error('Create Razorpay order error:', { error: error.message, stack: error.stack });
    res.status(500).json({ message: error.message || 'Failed to create payment order' });
  }
});

// POST /api/payments/webhook
router.post('/webhook', async (req, res) => {
  try {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

    if (!webhookSecret) {
      logger.warn('Razorpay webhook secret not configured, skipping webhook verification');
      return res.json({ received: true });
    }

    const signature = req.get('x-razorpay-signature');
    // Use the raw body that was captured before JSON parsing
    const body = req.rawBody || JSON.stringify(req.body);

    const crypto = await import('crypto');
    const expectedSignature = crypto.createHmac('sha256', webhookSecret).update(body).digest('hex');

    if (expectedSignature !== signature) {
      logger.error('Webhook signature verification failed', { 
        received: signature, 
        expected: expectedSignature 
      });
      return res.status(400).json({ message: 'Webhook signature verification failed' });
    }

    const event = req.body.event;
    if (event === 'payment.authorized') {
      logger.info('Payment authorized:', { id: req.body.payload?.payment?.entity?.id });
      const paymentId = req.body.payload?.payment?.entity?.id;
      const razorpayOrderId = req.body.payload?.payment?.entity?.order_id;
      if (razorpayOrderId) {
        const { query } = await import('../db.js');
        await query(
          "UPDATE orders SET payment_status = 'paid', status = 'processing', updated_at = CURRENT_TIMESTAMP WHERE razorpay_order_id = $1 AND payment_status != 'paid'",
          [razorpayOrderId]
        ).catch(err => logger.warn('Webhook order update failed:', { error: err.message }));
      }
    } else if (event === 'payment.failed') {
      logger.warn('Payment failed:', { id: req.body.payload?.payment?.entity?.id });
    }

    return res.json({ received: true });
  } catch (error) {
    logger.error('Webhook handler error:', { error: error.message, stack: error.stack });
    res.status(500).json({ message: 'Webhook handler error' });
  }
});
*/

// GET /api/payments/config
router.get('/config', (req, res) => {
  res.json({
    publishableKey: '',
    isConfigured: false,
  });
});

export default router;

