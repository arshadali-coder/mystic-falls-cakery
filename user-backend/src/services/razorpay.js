const crypto = require('crypto');
const Razorpay = require('razorpay');

function safeHexEqual(expectedHex, receivedHex) {
  if (typeof expectedHex !== 'string' || typeof receivedHex !== 'string') return false;
  const expected = expectedHex.trim().toLowerCase();
  const received = receivedHex.trim().toLowerCase();
  if (!/^[a-f0-9]+$/.test(expected) || !/^[a-f0-9]+$/.test(received)) return false;
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(received, 'hex');
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

function computePaymentSignature(razorpayOrderId, razorpayPaymentId, secret) {
  return crypto
    .createHmac('sha256', secret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');
}

function verifyPaymentSignature({ razorpayOrderId, razorpayPaymentId, razorpaySignature, secret }) {
  if (!secret || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    return false;
  }
  const expected = computePaymentSignature(razorpayOrderId, razorpayPaymentId, secret);
  return safeHexEqual(expected, razorpaySignature);
}

function computeWebhookSignature(rawBody, secret) {
  const payload = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody || ''), 'utf8');
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

function verifyWebhookSignature({ rawBody, signature, secret }) {
  if (!secret || !rawBody || !signature) return false;
  const expected = computeWebhookSignature(rawBody, secret);
  return safeHexEqual(expected, signature);
}

function createRazorpayClient(config) {
  if (!config.razorpayConfigured) return null;
  const instance = new Razorpay({
    key_id: config.razorpayKeyId,
    key_secret: config.razorpayKeySecret,
  });

  return {
    keyId: config.razorpayKeyId,
    async createOrder({ amountPaise, currency = 'INR', receipt, notes = {} }) {
      return instance.orders.create({
        amount: amountPaise,
        currency,
        receipt,
        notes,
      });
    },
  };
}

module.exports = {
  safeHexEqual,
  computePaymentSignature,
  verifyPaymentSignature,
  computeWebhookSignature,
  verifyWebhookSignature,
  createRazorpayClient,
};
