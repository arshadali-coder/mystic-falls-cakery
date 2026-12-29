const { z } = require('zod');
const { ORDER_STATUSES, PAYMENT_METHODS } = require('./orderStatus');

function normalizePhone(raw) {
  return String(raw || '').replace(/[\s\-()]/g, '');
}

const phoneSchema = z
  .string()
  .trim()
  .transform(normalizePhone)
  .refine((val) => /^\+?\d{10,15}$/.test(val), {
    message: 'Enter a valid mobile number (10 to 15 digits).',
  });

const customerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters.')
    .max(100, 'Full name must be 100 characters or fewer.'),
  phone: phoneSchema,
  email: z
    .union([z.string().trim().email('Enter a valid email address.').max(254), z.literal('')])
    .optional()
    .transform((val) => (val ? val.toLowerCase() : null)),
  address: z
    .string()
    .trim()
    .min(10, 'Please enter a complete delivery address (at least 10 characters).')
    .max(400, 'Delivery address must be 400 characters or fewer.'),
});

const cartAddonSchema = z.object({
  id: z.string().trim().min(1).max(120),
  groupId: z.string().trim().min(1).max(120).optional(),
});

const cartItemSchema = z.object({
  itemId: z.string().trim().min(1).max(120),
  qty: z.number().int().min(1).max(20),
  selectedVariants: z.record(z.string().min(1).max(120), z.string().min(1).max(120)).optional(),
  addons: z.array(cartAddonSchema).max(60).optional(),
  note: z.string().max(80).optional(),
});

const createOrderSchema = z.object({
  customer: customerSchema,
  paymentMethod: z.enum(PAYMENT_METHODS),
  items: z.array(cartItemSchema).min(1, 'Your cart is empty.').max(50),
});

const verifyPaymentSchema = z.object({
  orderId: z.string().uuid('Invalid order ID.'),
  razorpay_order_id: z.string().trim().min(1, 'Missing razorpay_order_id.').max(120),
  razorpay_payment_id: z.string().trim().min(1, 'Missing razorpay_payment_id.').max(120),
  razorpay_signature: z.string().trim().min(1, 'Missing razorpay_signature.').max(256),
});

const updateStatusSchema = z.object({
  status: z.enum(ORDER_STATUSES),
});

const uuidParamSchema = z.string().uuid('Invalid order ID.');

module.exports = {
  createOrderSchema,
  verifyPaymentSchema,
  updateStatusSchema,
  uuidParamSchema,
};
