const ORDER_STATUSES = [
  'pending_payment',
  'placed',
  'confirmed',
  'preparing',
  'out_for_delivery',
  'delivered',
  'cancelled',
];

const PAYMENT_STATUSES = ['pending', 'paid', 'failed', 'cod_pending'];
const PAYMENT_METHODS = ['online', 'cod'];

/**
 * Valid fulfillment transitions performed by staff via the admin API.
 * Note: transitioning pending_payment -> placed is strictly reserved for
 * verified Razorpay payment confirmation or webhook processing.
 */
const ADMIN_TRANSITIONS = Object.freeze({
  pending_payment: ['cancelled'],
  placed: ['confirmed', 'cancelled'],
  confirmed: ['preparing', 'cancelled'],
  preparing: ['out_for_delivery', 'cancelled'],
  out_for_delivery: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
});

function getAllowedTransitions(currentStatus) {
  return ADMIN_TRANSITIONS[currentStatus] || [];
}

function canAdminTransition(fromStatus, toStatus) {
  const allowed = ADMIN_TRANSITIONS[fromStatus];
  if (!allowed) return false;
  return allowed.includes(toStatus);
}

/**
 * Returns true if a payment success event should move the order to `placed`.
 * Already-fulfilled orders (confirmed, preparing, out_for_delivery, delivered)
 * are never downgraded back to `placed`.
 */
function shouldMarkOrderPlacedOnPayment(currentOrderStatus) {
  return currentOrderStatus === 'pending_payment';
}

module.exports = {
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  PAYMENT_METHODS,
  ADMIN_TRANSITIONS,
  getAllowedTransitions,
  canAdminTransition,
  shouldMarkOrderPlacedOnPayment,
};
