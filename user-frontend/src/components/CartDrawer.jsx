import React, { useEffect, useState } from 'react';
import { createOrder, verifyPayment } from '../lib/api';
import { loadRazorpayScript } from '../lib/razorpay';

function buildOrderItemsPayload(cart) {
  return cart.map((entry) => ({
    itemId: entry.itemId,
    qty: entry.qty,
    selectedVariants:
      entry.selectedVariants && Object.keys(entry.selectedVariants).length > 0
        ? entry.selectedVariants
        : undefined,
    addons:
      Array.isArray(entry.addons) && entry.addons.length > 0
        ? entry.addons.map((addon) => ({
            id: addon.id,
            ...(addon.groupId ? { groupId: addon.groupId } : {}),
          }))
        : undefined,
    note: entry.note ? entry.note.trim().slice(0, 80) : undefined,
  }));
}

export default function CartDrawer({
  outlet,
  cart,
  currentUser = null,
  accessToken = null,
  onClose,
  onUpdateQty,
  onRemove,
  onClearCart,
  isClosing = false,
}) {
  const [step, setStep] = useState('cart'); // 'cart' | 'checkout' | 'success'
  const [removingKeys, setRemovingKeys] = useState([]);
  const [customer, setCustomer] = useState({
    name: currentUser?.user_metadata?.full_name || currentUser?.user_metadata?.name || '',
    phone: '',
    email: currentUser?.email || '',
    address: '',
    payment: outlet.onlinePayments === false ? 'cod' : 'online',
  });
  useEffect(() => {
    setCustomer((prev) => {
      if (prev.payment === 'online' && outlet.onlinePayments === false && outlet.codEnabled !== false) return { ...prev, payment: 'cod' };
      if (prev.payment === 'cod' && outlet.codEnabled === false && outlet.onlinePayments !== false) return { ...prev, payment: 'online' };
      return prev;
    });
  }, [outlet.onlinePayments, outlet.codEnabled]);
  const [confirmedOrder, setConfirmedOrder] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');

  useEffect(() => {
    if (!currentUser) return;
    setCustomer((prev) => ({
      ...prev,
      name:
        prev.name ||
        currentUser.user_metadata?.full_name ||
        currentUser.user_metadata?.name ||
        '',
      email: prev.email || currentUser.email || '',
    }));
  }, [currentUser]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose, submitting]);

  const subtotal = cart.reduce((sum, entry) => sum + entry.unitPrice * entry.qty, 0);
  const meetsMin = subtotal >= outlet.minOrderAmount;
  const remaining = Math.max(0, outlet.minOrderAmount - subtotal);
  const deliveryThreshold = outlet.freeDeliveryThresholdInr ?? 499;
  const deliveryFee = subtotal === 0 ? 0 : subtotal >= deliveryThreshold ? 0 : (outlet.deliveryFeeInr ?? 39);
  const grandTotal = subtotal + deliveryFee;

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setCheckoutError('');
    setSubmitting(true);

    try {
      const payload = {
        customer: {
          name: customer.name.trim(),
          phone: customer.phone.trim(),
          email: customer.email.trim(),
          address: customer.address.trim(),
        },
        paymentMethod: customer.payment,
        items: buildOrderItemsPayload(cart),
      };

      const result = await createOrder(payload, accessToken);

      if (customer.payment === 'cod') {
        setConfirmedOrder(result.order);
        setStep('success');
        onClearCart();
        setSubmitting(false);
        return;
      }

      const rzp = result.razorpay;
      if (!rzp?.keyId || !rzp?.orderId) {
        throw new Error('Payment gateway order could not be initialized. Please try again.');
      }

      await loadRazorpayScript();

      const options = {
        key: rzp.keyId,
        amount: rzp.amount,
        currency: rzp.currency || 'INR',
        name: outlet.name,
        description: `Order ${result.order.orderNumber}`,
        order_id: rzp.orderId,
        prefill: {
          name: result.order.customer?.name || customer.name.trim(),
          email: result.order.customer?.email || customer.email.trim() || undefined,
          contact: result.order.customer?.phone || customer.phone.trim(),
        },
        notes: {
          orderNumber: result.order.orderNumber,
        },
        theme: {
          color: '#FACC15',
        },
        modal: {
          ondismiss: () => {
            setSubmitting(false);
            setCheckoutError(
              'Payment was cancelled before completion. Your cart is still intact — you can retry or switch to Cash on Delivery.'
            );
          },
        },
        handler: async (response) => {
          try {
            const verified = await verifyPayment(
              {
                orderId: result.order.id,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              },
              accessToken
            );
            setConfirmedOrder(verified.order);
            setStep('success');
            onClearCart();
          } catch (verifyErr) {
            setCheckoutError(
              verifyErr.message ||
                'Payment verification failed. Your cart has been kept intact. If money was deducted, please call the bakery with your order reference.'
            );
          } finally {
            setSubmitting(false);
          }
        },
      };

      const razorpayInstance = new window.Razorpay(options);
      razorpayInstance.on('payment.failed', (resp) => {
        const desc = resp?.error?.description || 'Payment failed at the payment gateway.';
        setSubmitting(false);
        setCheckoutError(
          `${desc} Your cart is still intact — please retry or choose Cash on Delivery.`
        );
      });
      razorpayInstance.open();
    } catch (err) {
      setSubmitting(false);
      setCheckoutError(
        err.message ||
          'Could not place your order right now. Your cart has been kept intact.'
      );
    }
  };

  const removeWithMotion = (key) => {
    if (removingKeys.includes(key)) return;
    setRemovingKeys((keys) => [...keys, key]);
    window.setTimeout(() => onRemove(key), 180);
  };

  return (
    <div
      className={`bakery-overlay fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs ${isClosing ? 'anim-fade-out' : 'anim-fade-in'}`}
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Shopping cart"
        onClick={(e) => e.stopPropagation()}
        className={`bakery-cart-drawer bakery-dialog w-full max-w-[440px] bg-light-surface h-full shadow-2xl flex flex-col ${isClosing ? 'anim-slide-right-out' : 'anim-slide-right'}`}
      >
        {/* Header */}
        <div className="bakery-dialog-heading px-5 py-4 bg-light-surface-container border-b border-light-outline-variant/60 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {step === 'checkout' && !submitting && (
              <button
                type="button"
                onClick={() => {
                  setCheckoutError('');
                  setStep('cart');
                }}
                aria-label="Back to cart"
                className="p-1.5 rounded-full hover:bg-light-surface-container-high"
              >
                <span className="material-symbols-outlined text-[20px]">arrow_back</span>
              </button>
            )}
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              {step === 'cart' && `Your Cart (${cart.reduce((a, b) => a + b.qty, 0)})`}
              {step === 'checkout' && 'Checkout Details'}
              {step === 'success' && 'Order Confirmed'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close cart"
            className="p-2 rounded-full hover:bg-light-surface-container-high disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          <div key={step} className="anim-step-in">
          {outlet.acceptingOrders === false && <p role="status" className="bakery-store-notice">Ordering is currently paused.</p>}
          {outlet.codEnabled === false && outlet.onlinePayments === false && <p role="status" className="bakery-store-notice">No payment methods are currently available.</p>}
          {step === 'success' && confirmedOrder ? (
            <div className="py-10 flex flex-col items-center text-center gap-4">
              <div className="w-16 h-16 rounded-full bg-success text-on-success flex items-center justify-center shadow-md">
                <span className="material-symbols-outlined text-[34px]">check</span>
              </div>
              <h3 className="font-headline text-headline-md text-light-on-surface">
                Thank you, {confirmedOrder.customer?.name || customer.name || 'foodie'}!
              </h3>
              <p className="font-body text-body-md text-light-on-surface-variant max-w-xs">
                Your order{' '}
                <strong className="font-mono text-light-on-surface">
                  {confirmedOrder.orderNumber}
                </strong>{' '}
                has been confirmed for delivery from {outlet.name}, Delta 1.
              </p>
              <div className="w-full rounded-md bg-light-surface-container-low p-4 text-left text-body-sm space-y-1.5 border border-light-outline-variant/50">
                <p>
                  <strong>Total:</strong> ₹{confirmedOrder.total}
                </p>
                <p>
                  <strong>Address:</strong> {confirmedOrder.customer?.address}
                </p>
                <p>
                  <strong>Phone:</strong> {confirmedOrder.customer?.phone}
                </p>
                <p>
                  <strong>Payment:</strong>{' '}
                  {confirmedOrder.paymentMethod === 'online'
                    ? `Online Paid (${confirmedOrder.razorpayPaymentId || 'Verified'})`
                    : 'Cash on Delivery'}
                </p>
              </div>
              <a
                href={`tel:${outlet.phone}`}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-light-primary-container text-light-on-primary-container font-label text-label-lg shadow-sm hover:shadow-md"
              >
                <span className="material-symbols-outlined text-[18px]">call</span>
                Call {outlet.phone}
              </a>
              <button
                type="button"
                onClick={onClose}
                className="font-label text-label-md text-light-secondary hover:underline mt-2"
              >
                Continue browsing menu
              </button>
            </div>
          ) : cart.length === 0 ? (
            <div className="py-16 flex flex-col items-center text-center gap-3">
              <div className="w-16 h-16 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface-variant">
                <span className="material-symbols-outlined text-[32px]">shopping_bag</span>
              </div>
              <h3 className="font-headline text-headline-sm text-light-on-surface">
                Your cart is empty
              </h3>
              <p className="font-body text-body-md text-light-on-surface-variant max-w-xs">
                Add designer cakes, warm waffles, jar cakes, or festive hampers to get started.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-2 px-6 py-2.5 rounded-full bg-light-primary-container text-light-on-primary-container font-label text-label-md shadow-sm"
              >
                Browse Menu
              </button>
            </div>
          ) : step === 'cart' ? (
            <div className="flex flex-col gap-4">
              {/* Minimum Order Progress */}
              {!meetsMin ? (
                <div className="rounded-md bg-light-error-container/60 px-3.5 py-2.5 text-body-sm text-light-on-error-container flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px]">info</span>
                  <span>
                    Add <strong>₹{remaining}</strong> more to meet the minimum order ({outlet.minOrderDisplay}).
                  </span>
                </div>
              ) : (
                <div className="rounded-md bg-light-surface-container-low px-3.5 py-2.5 text-body-sm text-light-on-surface-variant flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px] text-success">
                    local_shipping
                  </span>
                  <span>
                    {subtotal >= deliveryThreshold ? (
                      <strong className="text-success">Free delivery unlocked!</strong>
                    ) : (
                      <>
                        Add <strong>₹{deliveryThreshold - subtotal}</strong> more for <strong>free delivery</strong>.
                      </>
                    )}
                  </span>
                </div>
              )}

              {/* Cart Items */}
              <div className="flex flex-col gap-3">
                {cart.map((entry) => (
                  <div
                    key={entry.key}
                    className={`flex gap-3 p-3 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/50 shadow-xs transition-all duration-200 ${removingKeys.includes(entry.key) ? 'opacity-0 -translate-x-3 scale-95' : 'opacity-100 translate-x-0 scale-100'}`}
                  >
                    <img
                      src={entry.image || undefined}
                      alt={entry.name}
                      className="w-16 h-16 rounded-sm object-cover shrink-0 bg-light-surface-container-low"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-title text-title-md text-light-on-surface leading-snug">
                          {entry.name}
                        </p>
                        <button
                          type="button"
                          onClick={() => removeWithMotion(entry.key)}
                          aria-label={`Remove ${entry.name}`}
                          className="text-light-on-surface-variant hover:text-light-error shrink-0"
                        >
                          <span className="material-symbols-outlined text-[18px]">delete</span>
                        </button>
                      </div>

                      {entry.variantSummary && (
                        <p className="font-body text-[12px] text-light-on-surface-variant mt-0.5">
                          {entry.variantSummary}
                        </p>
                      )}
                      {entry.addons?.length > 0 && (
                        <p className="font-body text-[12px] text-light-on-surface-variant mt-0.5">
                          + {entry.addons.map((a) => a.name).join(', ')}
                        </p>
                      )}
                      {entry.note && (
                        <p className="font-body text-[12px] italic text-light-secondary mt-0.5">
                          “{entry.note}”
                        </p>
                      )}

                      <div className="flex items-center justify-between mt-2.5">
                        <span className="font-headline text-title-md tabular-nums">
                          ₹{entry.unitPrice * entry.qty}
                        </span>
                        <div className="inline-flex items-center rounded-full bg-light-surface-container border border-light-outline-variant/60 overflow-hidden">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(entry.key, entry.qty - 1)}
                            aria-label="Decrease quantity"
                            className="px-2.5 py-1 hover:bg-light-surface-container-high font-bold text-sm"
                          >
                            −
                          </button>
                          <span className="px-2 font-label text-label-sm tabular-nums">
                            <span key={entry.qty} className="anim-quantity">{entry.qty}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(entry.key, entry.qty + 1)}
                            aria-label="Increase quantity"
                            className="px-2.5 py-1 hover:bg-light-surface-container-high font-bold text-sm"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <form id="checkout-form" onSubmit={handlePlaceOrder} className="flex flex-col gap-4">
              {checkoutError && (
                <div
                  role="alert"
                  className="rounded-md bg-light-error-container/75 border border-light-error/30 px-3.5 py-3 text-body-sm text-light-on-error-container flex items-start gap-2"
                >
                  <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5">
                    error
                  </span>
                  <span>{checkoutError}</span>
                </div>
              )}

              {currentUser ? (
                <div className="rounded-md bg-light-surface-container-low px-3.5 py-2 text-body-sm text-light-on-surface-variant">
                  Ordering as <strong className="text-light-on-surface">{currentUser.email}</strong>
                </div>
              ) : (
                <div className="rounded-md bg-light-surface-container-low px-3.5 py-2 text-body-sm text-light-on-surface-variant">
                  Checking out as guest. You can optionally sign in from the account menu to save order history.
                </div>
              )}

              <div>
                <label
                  htmlFor="checkout-name"
                  className="block font-label text-label-md text-light-on-surface mb-1"
                >
                  Full Name *
                </label>
                <input
                  id="checkout-name"
                  required
                  type="text"
                  value={customer.name}
                  onChange={(e) => setCustomer((c) => ({ ...c, name: e.target.value }))}
                  placeholder="Your name"
                  className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2.5 text-body-md focus:border-light-secondary focus:ring-light-secondary"
                />
              </div>
              <div>
                <label
                  htmlFor="checkout-phone"
                  className="block font-label text-label-md text-light-on-surface mb-1"
                >
                  Mobile Number *
                </label>
                <input
                  id="checkout-phone"
                  required
                  type="tel"
                  value={customer.phone}
                  onChange={(e) => setCustomer((c) => ({ ...c, phone: e.target.value }))}
                  placeholder="+91 98765 43210"
                  className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2.5 text-body-md focus:border-light-secondary focus:ring-light-secondary"
                />
              </div>
              <div>
                <label
                  htmlFor="checkout-email"
                  className="block font-label text-label-md text-light-on-surface mb-1"
                >
                  Email <span className="font-body text-body-sm text-light-on-surface-variant">(optional)</span>
                </label>
                <input
                  id="checkout-email"
                  type="email"
                  value={customer.email}
                  onChange={(e) => setCustomer((c) => ({ ...c, email: e.target.value }))}
                  placeholder="you@example.com"
                  className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2.5 text-body-md focus:border-light-secondary focus:ring-light-secondary"
                />
              </div>
              <div>
                <label
                  htmlFor="checkout-address"
                  className="block font-label text-label-md text-light-on-surface mb-1"
                >
                  Delivery Address (Greater Noida) *
                </label>
                <textarea
                  id="checkout-address"
                  required
                  rows={3}
                  value={customer.address}
                  onChange={(e) => setCustomer((c) => ({ ...c, address: e.target.value }))}
                  placeholder="House / Flat no., Sector (Delta 1, Alpha 2, Beta 2, Jaypee Greens, Surajpur...)"
                  className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2.5 text-body-md focus:border-light-secondary focus:ring-light-secondary"
                />
              </div>
              <div>
                <span className="block font-label text-label-md text-light-on-surface mb-2">
                  Payment Method
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'online', label: 'Online / UPI', icon: 'qr_code_2' },
                    { id: 'cod', label: 'Cash on Delivery', icon: 'payments' },
                  ].filter((pm) => pm.id === 'online' ? outlet.onlinePayments !== false : outlet.codEnabled !== false).map((pm) => (
                    <button
                      key={pm.id}
                      type="button"
                      disabled={submitting}
                      onClick={() => setCustomer((c) => ({ ...c, payment: pm.id }))}
                      className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-md border font-label text-label-md transition-all ${
                        customer.payment === pm.id
                          ? 'bg-light-secondary-container border-light-primary text-light-on-surface'
                          : 'bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface-variant'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[18px]">{pm.icon}</span>
                      {pm.label}
                    </button>
                  ))}
                </div>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                You’ll see your final total before confirming your order.
              </p>
            </form>
          )}
          </div>
        </div>

        {/* Footer Totals & CTA */}
        {cart.length > 0 && step !== 'success' && (
          <div className="p-5 bg-light-surface-container border-t border-light-outline-variant/60 space-y-3">
            <div className="space-y-1.5 text-body-md">
              <div className="flex justify-between text-light-on-surface-variant">
                <span>Item subtotal</span>
                <span className="tabular-nums">₹{subtotal}</span>
              </div>
              <div className="flex justify-between text-light-on-surface-variant">
                <span>Delivery fee</span>
                <span className="tabular-nums">
                  {deliveryFee === 0 ? (
                    <strong className="text-success">FREE</strong>
                  ) : (
                    `₹${deliveryFee}`
                  )}
                </span>
              </div>
              <div className="flex justify-between font-headline text-headline-sm text-light-on-surface pt-2 border-t border-light-outline-variant/50">
                <span>To Pay</span>
                <span className="tabular-nums">₹{grandTotal}</span>
              </div>
            </div>

            {step === 'cart' ? (
              <button
                type="button"
                disabled={!meetsMin || outlet.acceptingOrders === false || (outlet.codEnabled === false && outlet.onlinePayments === false)}
                onClick={() => {
                  setCheckoutError('');
                  setStep('checkout');
                }}
                className={`w-full py-3 rounded-full font-label text-label-lg shadow-sm transition-all ${
                  meetsMin
                    ? 'bg-light-primary-container text-light-on-primary-container hover:shadow-md'
                    : 'bg-light-surface-container-highest text-light-on-surface-variant cursor-not-allowed'
                }`}
              >
                Proceed to Checkout · ₹{grandTotal}
              </button>
            ) : (
              <button
                type="submit"
                form="checkout-form"
                disabled={submitting}
                className="w-full py-3 rounded-full bg-light-primary-container text-light-on-primary-container font-label text-label-lg shadow-sm hover:shadow-md transition-shadow disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {submitting
                  ? customer.payment === 'online'
                    ? 'Opening Razorpay…'
                    : 'Placing Order…'
                  : customer.payment === 'online'
                    ? `Pay ₹${grandTotal} with Razorpay`
                    : `Place COD Order · ₹${grandTotal}`}
              </button>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
