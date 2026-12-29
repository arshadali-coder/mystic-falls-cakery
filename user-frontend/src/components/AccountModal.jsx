import React, { useEffect, useState } from 'react';
import { fetchMyOrders } from '../lib/api';

const STATUS_LABELS = {
  pending_payment: 'Awaiting payment',
  placed: 'Order placed',
  confirmed: 'Confirmed',
  preparing: 'Baking / Preparing',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

const PAYMENT_LABELS = {
  paid: 'Paid',
  pending: 'Payment pending',
  failed: 'Payment failed',
  cod_pending: 'Cash on delivery',
};

function getDisplayName(user) {
  return (
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.email?.split('@')[0] ||
    'Customer'
  );
}

export default function AccountModal({
  user,
  accessToken,
  isConfigured,
  authLoading,
  authError,
  onSignIn,
  onSignOut,
  onClose,
  pageMode = false,
}) {
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState('');
  const [busyAction, setBusyAction] = useState(false);

  useEffect(() => {
    if (pageMode) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose, pageMode]);

  useEffect(() => {
    if (!user || !accessToken) {
      setOrders([]);
      setOrdersError('');
      return;
    }
    let cancelled = false;
    setOrdersLoading(true);
    setOrdersError('');
    fetchMyOrders(accessToken)
      .then((res) => {
        if (!cancelled) setOrders(res.orders || []);
      })
      .catch((err) => {
        if (!cancelled) setOrdersError(err.message || 'Unable to load your orders.');
      })
      .finally(() => {
        if (!cancelled) setOrdersLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, accessToken]);

  const handleSignIn = async () => {
    setBusyAction(true);
    try {
      await onSignIn();
    } finally {
      setBusyAction(false);
    }
  };

  const handleSignOut = async () => {
    setBusyAction(true);
    try {
      await onSignOut();
    } finally {
      setBusyAction(false);
    }
  };

  const displayName = getDisplayName(user);
  const avatarUrl = user?.user_metadata?.avatar_url || user?.user_metadata?.picture || '';

  return (
    <div
      className={pageMode ? 'customer-account-content' : 'bakery-overlay fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-0 sm:p-4 anim-fade-in'}
      onClick={pageMode ? undefined : onClose}
    >
      <div
        role={pageMode ? 'region' : 'dialog'}
        aria-modal={pageMode ? undefined : true}
        aria-label="Account"
        onClick={(e) => e.stopPropagation()}
        className={pageMode ? 'customer-account-card' : 'bakery-account-modal bakery-dialog w-full sm:max-w-[500px] max-h-[88vh] rounded-t-lg sm:rounded-lg bg-light-surface shadow-2xl flex flex-col overflow-hidden anim-slide-up'}
      >
        {/* Header */}
        <div className="bakery-dialog-heading px-5 py-4 bg-light-surface-container border-b border-light-outline-variant/60 flex items-center justify-between">
          <h2 className="font-headline text-headline-sm text-light-on-surface">
            {user ? 'Your Account' : 'Sign in'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="p-2 rounded-full hover:bg-light-surface-container-high"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-5">
          {authError && (
            <div
              role="alert"
              className="rounded-md bg-light-error-container/70 px-3.5 py-2.5 text-body-sm text-light-on-error-container flex items-start gap-2"
            >
              <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5">error</span>
              <span>{authError}</span>
            </div>
          )}

          {authLoading ? (
            <div className="py-10 text-center text-body-md text-light-on-surface-variant">
              Checking your sign-in session…
            </div>
          ) : !user ? (
            <div className="space-y-4 text-center py-4">
              <div className="mx-auto w-14 h-14 rounded-full bg-light-primary-container flex items-center justify-center text-light-on-primary-container">
                <span className="material-symbols-outlined text-[30px]">person</span>
              </div>
              <div className="space-y-1.5">
                <h3 className="font-headline text-headline-sm text-light-on-surface">
                  Sign in with Google
                </h3>
                <p className="font-body text-body-md text-light-on-surface-variant max-w-sm mx-auto">
                  View your order history and pre-fill checkout details. You can still place orders
                  as a guest anytime.
                </p>
              </div>

              {!isConfigured && (
                <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant/60 px-3.5 py-2.5 text-left text-body-sm text-light-on-surface-variant">
                  Google sign-in is currently unavailable. You can continue browsing and use guest checkout.
                </div>
              )}

              <button
                type="button"
                onClick={handleSignIn}
                disabled={busyAction || !isConfigured}
                className={`w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-full font-label text-label-lg transition-all ${
                  isConfigured && !busyAction
                    ? 'bg-light-primary-container text-light-on-primary-container shadow-sm hover:shadow-md'
                    : 'bg-light-surface-container-highest text-light-on-surface-variant cursor-not-allowed'
                }`}
              >
                <span className="material-symbols-outlined text-[20px]">login</span>
                {busyAction ? 'Redirecting to Google…' : 'Continue with Google'}
              </button>
            </div>
          ) : (
            <>
              {/* Profile card */}
              <div className="flex items-center justify-between gap-3 p-4 rounded-md bg-light-surface-container-low border border-light-outline-variant/60">
                <div className="flex items-center gap-3 min-w-0">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt=""
                      className="w-11 h-11 rounded-full object-cover shrink-0 border border-light-outline-variant"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-full bg-light-primary-container text-light-on-primary-container font-headline text-title-lg flex items-center justify-center shrink-0">
                      {displayName.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="font-title text-title-lg text-light-on-surface truncate">
                      {displayName}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                      {user.email}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={busyAction}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-high font-label text-label-md text-light-on-surface"
                >
                  <span className="material-symbols-outlined text-[16px]">logout</span>
                  Sign out
                </button>
              </div>

              {/* Order History */}
              <div className="space-y-3">
                <h3 className="font-headline text-headline-sm text-light-on-surface">
                  My Orders
                </h3>

                {ordersLoading ? (
                  <p className="py-6 text-center text-body-md text-light-on-surface-variant">
                    Loading your orders…
                  </p>
                ) : ordersError ? (
                  <div
                    role="alert"
                    className="rounded-md bg-light-error-container/60 px-3.5 py-3 text-body-sm text-light-on-error-container"
                  >
                    {ordersError}
                  </div>
                ) : orders.length === 0 ? (
                  <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant/50 p-6 text-center space-y-1">
                    <p className="font-title text-title-md text-light-on-surface">
                      No orders yet
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Orders you place while signed in will appear here.
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-3">
                    {orders.map((order) => (
                      <li
                        key={order.id}
                        className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-3.5 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-mono-sm text-light-on-surface font-semibold">
                            {order.orderNumber}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm">
                            {STATUS_LABELS[order.orderStatus] || order.orderStatus}
                          </span>
                        </div>
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          {(order.items || [])
                            .map((it) => `${it.qty}× ${it.name}`)
                            .join(', ')}
                        </p>
                        <div className="flex items-center justify-between pt-2 border-t border-light-outline-variant/40 text-body-sm">
                          <span className="text-light-on-surface-variant">
                            {PAYMENT_LABELS[order.paymentStatus] || order.paymentStatus} ·{' '}
                            {new Date(order.createdAt).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </span>
                          <strong className="font-headline text-title-md tabular-nums text-light-on-surface">
                            ₹{order.total}
                          </strong>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
