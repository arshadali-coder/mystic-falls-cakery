import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { fetchAdminOrders, updateAdminOrderStatus } from './lib/api';

const STATUS_LABELS = {
  all: 'All Orders',
  pending_payment: 'Pending Payment',
  placed: 'Placed',
  confirmed: 'Confirmed',
  preparing: 'Preparing',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

const ACTION_LABELS = {
  confirmed: 'Confirm Order',
  preparing: 'Start Preparing',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Mark Delivered',
  cancelled: 'Cancel Order',
};

const PAYMENT_LABELS = {
  paid: 'Paid (Online)',
  pending: 'Payment Pending',
  failed: 'Payment Failed',
  cod_pending: 'Cash on Delivery',
};

function statusBadgeClass(status) {
  switch (status) {
    case 'delivered':
      return 'badge badge-green';
    case 'cancelled':
      return 'badge badge-red';
    case 'pending_payment':
      return 'badge badge-amber';
    case 'placed':
    case 'confirmed':
    case 'preparing':
    case 'out_for_delivery':
      return 'badge badge-blue';
    default:
      return 'badge badge-neutral';
  }
}

function paymentBadgeClass(status) {
  switch (status) {
    case 'paid':
      return 'badge badge-green';
    case 'failed':
      return 'badge badge-red';
    case 'pending':
      return 'badge badge-amber';
    case 'cod_pending':
    default:
      return 'badge badge-neutral';
  }
}

function formatDateTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function App() {
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(Boolean(supabase));
  const [authError, setAuthError] = useState('');

  const [orders, setOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [ordersError, setOrdersError] = useState('');
  const [unauthorizedMessage, setUnauthorizedMessage] = useState('');

  const [statusFilter, setStatusFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return undefined;
    }

    let mounted = true;
    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!mounted) return;
        if (error) setAuthError(error.message);
        setSession(data?.session || null);
        setAuthLoading(false);
      })
      .catch(() => {
        if (!mounted) return;
        setAuthLoading(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession || null);
      setUnauthorizedMessage('');
      setOrdersError('');
      setAuthError('');
      setAuthLoading(false);
    });

    return () => {
      mounted = false;
      listener?.subscription?.unsubscribe();
    };
  }, []);

  const loadOrders = useCallback(async () => {
    const token = session?.access_token;
    if (!token) return;
    setLoadingOrders(true);
    setOrdersError('');
    setUnauthorizedMessage('');
    setActionError('');

    try {
      const data = await fetchAdminOrders(token, { status: statusFilter, search: searchTerm });
      setOrders(data.orders || []);
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        setOrders([]);
        setUnauthorizedMessage(err.message || 'Your account is not authorized to view admin orders.');
      } else {
        setOrdersError(err.message || 'Failed to load orders.');
      }
    } finally {
      setLoadingOrders(false);
    }
  }, [session?.access_token, statusFilter, searchTerm]);

  useEffect(() => {
    if (session?.access_token) {
      loadOrders();
    } else {
      setOrders([]);
      setUnauthorizedMessage('');
      setOrdersError('');
    }
  }, [session?.access_token, loadOrders]);

  const handleSignIn = async () => {
    if (!supabase) return;
    setAuthError('');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    if (error) {
      setAuthError(error.message || 'Failed to start Google sign-in.');
    }
  };

  const handleSignOut = async () => {
    if (!supabase) return;
    setAuthError('');
    await supabase.auth.signOut();
  };

  const handleStatusUpdate = async (orderId, nextStatus) => {
    if (!session?.access_token) return;
    setUpdatingOrderId(orderId);
    setActionError('');
    try {
      const res = await updateAdminOrderStatus(session.access_token, orderId, nextStatus);
      const updated = res.order;
      setOrders((prev) =>
        prev
          .map((o) => (o.id === updated.id ? updated : o))
          .filter((o) => statusFilter === 'all' || o.orderStatus === statusFilter)
      );
    } catch (err) {
      if (err.status === 403 || err.status === 401) {
        setUnauthorizedMessage(err.message || 'You are not authorized to update orders.');
      } else {
        setActionError(err.message || 'Failed to update order status.');
      }
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const stats = useMemo(() => {
    const activeKitchen = orders.filter((o) => ['placed', 'confirmed', 'preparing'].includes(o.orderStatus)).length;
    const outForDelivery = orders.filter((o) => o.orderStatus === 'out_for_delivery').length;
    const paidRevenue = orders
      .filter((o) => o.paymentStatus === 'paid' && o.orderStatus !== 'cancelled')
      .reduce((sum, o) => sum + Number(o.total || 0), 0);
    return {
      totalCount: orders.length,
      activeKitchen,
      outForDelivery,
      paidRevenue,
    };
  }, [orders]);

  const user = session?.user || null;

  return (
    <div>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">MF</span>
            <div>
              <h1 className="brand-title">Mystic Falls Cakery</h1>
              <div className="brand-sub">Staff Order Fulfillment Dashboard</div>
            </div>
          </div>

          {user && (
            <div className="user-actions">
              <span className="user-chip">{user.email}</span>
              <button type="button" className="btn" onClick={handleSignOut}>
                Sign out
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="container">
        {authLoading ? (
          <section className="center-card" aria-live="polite">
            <h2>Checking staff session…</h2>
            <p>Connecting to Supabase Auth.</p>
          </section>
        ) : !user ? (
          <section className="center-card">
            <h2>Staff Sign In</h2>
            <p>
              Sign in with your authorized Google account to manage Mystic Falls Cakery orders and
              fulfillment statuses.
            </p>
            {!isSupabaseConfigured && (
              <div className="notice">
                <strong>Setup required:</strong> Set <code className="mono">VITE_SUPABASE_URL</code>{' '}
                and <code className="mono">VITE_SUPABASE_ANON_KEY</code> in{' '}
                <code className="mono">admin-panel/.env</code>, and configure{' '}
                <code className="mono">ADMIN_EMAILS</code> in{' '}
                <code className="mono">user-backend/.env</code>.
              </div>
            )}
            {authError && (
              <div role="alert" className="notice notice-error">
                {authError}
              </div>
            )}
            <button
              type="button"
              className="btn btn-primary"
              disabled={!isSupabaseConfigured}
              onClick={handleSignIn}
            >
              Sign in with Google
            </button>
          </section>
        ) : unauthorizedMessage ? (
          <section className="center-card" role="alert">
            <h2>Unauthorized Account</h2>
            <p>{unauthorizedMessage}</p>
            <div className="notice">
              Signed in as <strong>{user.email}</strong>. Access is enforced by the backend{' '}
              <code className="mono">ADMIN_EMAILS</code> allowlist.
            </div>
            <div className="action-buttons">
              <button type="button" className="btn" onClick={loadOrders}>
                Retry
              </button>
              <button type="button" className="btn btn-primary" onClick={handleSignOut}>
                Sign out &amp; switch account
              </button>
            </div>
          </section>
        ) : (
          <>
            <section className="stats-grid" aria-label="Order summary">
              <div className="stat-card">
                <div className="stat-label">Visible Orders</div>
                <div className="stat-value">{stats.totalCount}</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Active Kitchen</div>
                <div className="stat-value">{stats.activeKitchen}</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Out for Delivery</div>
                <div className="stat-value">{stats.outForDelivery}</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Online Paid Revenue</div>
                <div className="stat-value">₹{stats.paidRevenue}</div>
              </div>
            </section>

            <section className="toolbar" aria-label="Order filters">
              <div className="filter-pills" role="tablist" aria-label="Filter by status">
                {Object.keys(STATUS_LABELS).map((status) => (
                  <button
                    key={status}
                    type="button"
                    role="tab"
                    aria-selected={statusFilter === status}
                    className={`pill ${statusFilter === status ? 'active' : ''}`}
                    onClick={() => setStatusFilter(status)}
                  >
                    {STATUS_LABELS[status]}
                  </button>
                ))}
              </div>

              <div className="search-controls">
                <input
                  type="search"
                  className="search-input"
                  aria-label="Search orders"
                  placeholder="Search order #, name, phone…"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
                <button
                  type="button"
                  className="btn"
                  disabled={loadingOrders}
                  onClick={loadOrders}
                >
                  {loadingOrders ? 'Refreshing…' : 'Refresh'}
                </button>
              </div>
            </section>

            {ordersError && (
              <div role="alert" className="notice notice-error" style={{ marginBottom: 16 }}>
                {ordersError}{' '}
                <button
                  type="button"
                  className="btn"
                  style={{ marginLeft: 10 }}
                  onClick={loadOrders}
                >
                  Retry
                </button>
              </div>
            )}

            {actionError && (
              <div role="alert" className="notice notice-error" style={{ marginBottom: 16 }}>
                {actionError}
              </div>
            )}

            {loadingOrders && orders.length === 0 ? (
              <div className="empty-state" aria-live="polite">
                <h3>Loading orders…</h3>
                <p>Fetching live order data from the backend.</p>
              </div>
            ) : orders.length === 0 ? (
              <div className="empty-state">
                <h3>No orders found</h3>
                <p>
                  {statusFilter === 'all' && !searchTerm.trim()
                    ? 'New customer orders will appear here as soon as they are placed.'
                    : 'No orders match the current status filter or search query.'}
                </p>
              </div>
            ) : (
              <div className="orders-list">
                {orders.map((order) => (
                  <article key={order.id} className="order-card">
                    <div className="order-head">
                      <div className="order-id-block">
                        <span className="order-number mono">{order.orderNumber}</span>
                        <span className="order-time">Placed {formatDateTime(order.createdAt)}</span>
                      </div>
                      <div className="badges">
                        <span className={statusBadgeClass(order.orderStatus)}>
                          {STATUS_LABELS[order.orderStatus] || order.orderStatus}
                        </span>
                        <span className={paymentBadgeClass(order.paymentStatus)}>
                          {PAYMENT_LABELS[order.paymentStatus] || order.paymentStatus}
                        </span>
                      </div>
                    </div>

                    <div className="order-grid">
                      <div className="customer-info">
                        <div className="section-title">Customer &amp; Delivery</div>
                        <p>
                          <strong>{order.customer?.name}</strong>
                        </p>
                        <p>
                          <a href={`tel:${order.customer?.phone}`}>{order.customer?.phone}</a>
                        </p>
                        {order.customer?.email && <p>{order.customer.email}</p>}
                        <p>{order.customer?.address}</p>
                      </div>

                      <div>
                        <div className="section-title">
                          Items ({(order.items || []).reduce((sum, it) => sum + (it.qty || 1), 0)})
                        </div>
                        <ul className="items-list">
                          {(order.items || []).map((item, idx) => (
                            <li key={`${order.id}-${item.itemId}-${idx}`} className="item-row">
                              <div className="item-row-top">
                                <span>
                                  {item.qty}× {item.name}
                                </span>
                                <span className="mono">₹{item.lineTotal}</span>
                              </div>
                              {item.variantSummary && (
                                <div className="item-meta">{item.variantSummary}</div>
                              )}
                              {Array.isArray(item.addons) && item.addons.length > 0 && (
                                <div className="item-meta">
                                  + {item.addons.map((a) => `${a.name} (₹${a.price})`).join(', ')}
                                </div>
                              )}
                              {item.note && <div className="item-note">“{item.note}”</div>}
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div>
                        <div className="section-title">Totals &amp; Payment</div>
                        <div className="totals-box">
                          <div className="totals-row">
                            <span>Subtotal</span>
                            <span>₹{order.subtotal}</span>
                          </div>
                          <div className="totals-row">
                            <span>Delivery</span>
                            <span>{order.deliveryFee === 0 ? 'FREE' : `₹${order.deliveryFee}`}</span>
                          </div>
                          <div className="totals-row totals-grand">
                            <span>Total</span>
                            <span>₹{order.total}</span>
                          </div>
                        </div>
                        <div className="rzp-ids">
                          <div>Method: {order.paymentMethod === 'online' ? 'Razorpay Online' : 'COD'}</div>
                          {order.razorpayOrderId && (
                            <div className="mono">RZP Order: {order.razorpayOrderId}</div>
                          )}
                          {order.razorpayPaymentId && (
                            <div className="mono">RZP Pay: {order.razorpayPaymentId}</div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="order-actions">
                      <span className="order-time">
                        Last updated {formatDateTime(order.updatedAt)}
                      </span>
                      <div className="action-buttons">
                        {(order.allowedTransitions || []).length === 0 ? (
                          <span className="order-time">No further transitions available</span>
                        ) : (
                          order.allowedTransitions.map((nextStatus) => (
                            <button
                              key={nextStatus}
                              type="button"
                              disabled={updatingOrderId === order.id}
                              className={
                                nextStatus === 'cancelled' ? 'btn btn-danger' : 'btn btn-primary'
                              }
                              onClick={() => handleStatusUpdate(order.id, nextStatus)}
                            >
                              {updatingOrderId === order.id
                                ? 'Updating…'
                                : ACTION_LABELS[nextStatus] || STATUS_LABELS[nextStatus] || nextStatus}
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
