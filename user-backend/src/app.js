const crypto = require('crypto');
const path = require('path');
const { createSiteStore } = require('./admin/siteStore');
const { createLocalAdminAuth } = require('./admin/localAuth');
const { createLocalOrderStore } = require('./admin/localOrderStore');
const { installAdminRoutes } = require('./admin/routes');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const { loadConfig } = require('./config');
const { loadCatalog, calculateAndValidateOrder, PricingError } = require('./catalog');
const {
  createOrderSchema,
  verifyPaymentSchema,
  updateStatusSchema,
  uuidParamSchema,
} = require('./validation');
const {
  ORDER_STATUSES,
  canAdminTransition,
  shouldMarkOrderPlacedOnPayment,
} = require('./orderStatus');
const {
  createRazorpayClient,
  verifyPaymentSignature,
  verifyWebhookSignature,
} = require('./services/razorpay');
const { createSupabaseOrderStore } = require('./services/orderStore');
const { createAuthService } = require('./services/authService');
const { createAuthMiddleware } = require('./middleware/auth');

function generateOrderNumber() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `MFC-${datePart}-${randomPart}`;
}

function formatZodError(error) {
  return error.issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
  }));
}

function createApp(overrides = {}) {
  const config = overrides.config || loadConfig();
  let catalog = overrides.catalog || loadCatalog();
  const siteStore = overrides.siteStore !== undefined ? overrides.siteStore : config.nodeEnv === 'test' ? null : createSiteStore({ file: path.join(config.dataDir, 'storefront.json'), seed: catalog, config });
  if (siteStore) catalog = siteStore.getCatalog();
  const localAuth = createLocalAdminAuth(config);
  const orderStore = overrides.orderStore !== undefined
    ? overrides.orderStore
    : (createSupabaseOrderStore(config) || (localAuth.enabled ? createLocalOrderStore(path.join(config.dataDir, 'orders.json')) : null));
  const razorpayClient = overrides.razorpayClient !== undefined
    ? overrides.razorpayClient
    : createRazorpayClient(config);
  const authService = overrides.authService !== undefined
    ? overrides.authService
    : createAuthService(config);

  const { optionalAuth, requireAuth, requireAdmin: requireCloudAdmin } = createAuthMiddleware({ authService, config });
  const requireAdmin = (req, res, next) => {
    const localUser = localAuth.resolve(req);
    if (localUser) { req.user = localUser; return next(); }
    if (/^Bearer\s+local_/i.test(req.headers.authorization || '')) return res.status(401).json({ error: 'Your local admin session has expired. Please sign in again.', code: 'INVALID_TOKEN' });
    return requireCloudAdmin(req, res, next);
  };

  const app = express();
  app.set('trust proxy', 1);

  app.use(helmet());

  const allowedOrigins = new Set(config.corsOrigins);
  app.use(
    cors({
      origin(origin, callback) {
        // Allow non-browser requests (curl, server-to-server webhooks, tests)
        if (!origin) return callback(null, true);
        if (allowedOrigins.has(origin)) return callback(null, true);
        const err = new Error('Origin not allowed by CORS policy');
        err.status = 403;
        err.code = 'CORS_FORBIDDEN';
        return callback(err);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'x-razorpay-signature', 'x-razorpay-event-id'],
    })
  );

  // Rate limiters (relaxed when explicitly disabled in unit tests)
  const makeLimiter = (windowMs, max, message) => {
    if (overrides.disableRateLimit) {
      return (req, res, next) => next();
    }
    return rateLimit({
      windowMs,
      max,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: message, code: 'RATE_LIMITED' },
    });
  };

  const apiLimiter = makeLimiter(15 * 60 * 1000, 300, 'Too many requests. Please try again shortly.');
  const orderLimiter = makeLimiter(15 * 60 * 1000, 30, 'Too many order attempts. Please wait a few minutes.');
  const verifyLimiter = makeLimiter(15 * 60 * 1000, 40, 'Too many payment verification attempts.');
  const webhookLimiter = makeLimiter(5 * 60 * 1000, 120, 'Too many webhook requests.');

  // IMPORTANT: Webhook route MUST receive the raw body Buffer before express.json()
  app.post(
    '/api/webhooks/razorpay',
    webhookLimiter,
    express.raw({ type: 'application/json', limit: '1mb' }),
    async (req, res, next) => {
      try {
        if (!config.razorpayWebhookConfigured) {
          return res.status(503).json({
            error: 'Razorpay webhook secret is not configured on the server.',
            code: 'WEBHOOK_NOT_CONFIGURED',
          });
        }
        if (!orderStore) {
          return res.status(503).json({
            error: 'Database is not configured on the server.',
            code: 'DB_NOT_CONFIGURED',
          });
        }

        const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
        const signature = req.headers['x-razorpay-signature'];
        if (!verifyWebhookSignature({ rawBody, signature, secret: config.razorpayWebhookSecret })) {
          return res.status(400).json({
            error: 'Invalid Razorpay webhook signature.',
            code: 'INVALID_WEBHOOK_SIGNATURE',
          });
        }

        let payload;
        try {
          payload = JSON.parse(rawBody.toString('utf8'));
        } catch {
          return res.status(400).json({ error: 'Invalid webhook JSON payload.', code: 'INVALID_JSON' });
        }

        const eventType = String(payload?.event || '');
        const paymentEntity = payload?.payload?.payment?.entity || null;
        const orderEntity = payload?.payload?.order?.entity || null;
        const razorpayOrderId = paymentEntity?.order_id || orderEntity?.id || null;
        const razorpayPaymentId = paymentEntity?.id || null;

        const headerEventId = req.headers['x-razorpay-event-id'];
        const eventId =
          typeof headerEventId === 'string' && headerEventId.trim()
            ? headerEventId.trim()
            : crypto.createHash('sha256').update(rawBody).digest('hex');

        const recorded = await orderStore.recordWebhookEvent({
          provider: 'razorpay',
          eventId,
          eventType,
          razorpayOrderId,
          razorpayPaymentId,
          payload,
        });

        if (recorded.duplicate) {
          return res.status(200).json({ status: 'duplicate', idempotent: true });
        }

        if (!['payment.captured', 'order.paid', 'payment.failed'].includes(eventType)) {
          return res.status(200).json({ status: 'ignored', event: eventType });
        }

        if (!razorpayOrderId) {
          return res.status(200).json({ status: 'ignored', reason: 'missing_order_id' });
        }

        const order = await orderStore.getOrderByRazorpayOrderId(razorpayOrderId);
        if (!order) {
          return res.status(200).json({ status: 'ignored', reason: 'order_not_found' });
        }

        if (eventType === 'payment.captured' || eventType === 'order.paid') {
          const eventAmount = paymentEntity?.amount ?? orderEntity?.amount_paid ?? orderEntity?.amount;
          const eventCurrency = paymentEntity?.currency ?? orderEntity?.currency;

          if (eventCurrency && eventCurrency !== order.currency) {
            return res.status(400).json({
              error: 'Webhook currency mismatch.',
              code: 'CURRENCY_MISMATCH',
            });
          }
          if (typeof eventAmount === 'number' && eventAmount !== order.totalPaise) {
            return res.status(400).json({
              error: 'Webhook payment amount mismatch.',
              code: 'AMOUNT_MISMATCH',
            });
          }

          if (order.paymentStatus !== 'paid') {
            await orderStore.updateOrder(order.id, {
              paymentStatus: 'paid',
              orderStatus: shouldMarkOrderPlacedOnPayment(order.orderStatus)
                ? 'placed'
                : order.orderStatus,
              razorpayPaymentId: razorpayPaymentId || order.razorpayPaymentId,
              paidAt: order.paidAt || new Date().toISOString(),
            });
          }
          return res.status(200).json({ status: 'processed', event: eventType, orderId: order.id });
        }

        if (eventType === 'payment.failed') {
          // Never overwrite an already paid order
          if (order.paymentStatus !== 'paid' && order.orderStatus === 'pending_payment') {
            await orderStore.updateOrder(order.id, {
              paymentStatus: 'failed',
              razorpayPaymentId: razorpayPaymentId || order.razorpayPaymentId,
            });
          }
          return res.status(200).json({ status: 'processed', event: eventType, orderId: order.id });
        }

        return res.status(200).json({ status: 'ignored' });
      } catch (err) {
        return next(err);
      }
    }
  );

  // JSON parsing for all non-webhook endpoints
  app.use('/api/admin/media', requireAdmin, express.json({ limit: '6mb' }));
  app.use(express.json({ limit: '1mb' }));
  app.use('/api', apiLimiter);
  app.use('/api', (_req, _res, next) => { if (siteStore) catalog = siteStore.getCatalog(); next(); });
  if (config.dataDir) app.use('/uploads', express.static(path.join(config.dataDir, 'uploads'), { dotfiles: 'deny', maxAge: '1d', setHeaders: (res) => { res.set('Cross-Origin-Resource-Policy', 'cross-origin'); res.set('X-Content-Type-Options', 'nosniff'); } }));
  installAdminRoutes(app, { config, siteStore, orderStore, requireAdmin, localAuth, loginLimiter: makeLimiter(15 * 60 * 1000, 10, 'Too many sign-in attempts. Try again in 15 minutes.') });

  // Health & readiness endpoint (does not leak secrets)
  app.get('/api/health', (req, res) => {
    res.json({
      status: 'ok',
      service: 'mystic-falls-cakery-backend',
      catalogItems: Array.isArray(catalog.items) ? catalog.items.length : 0,
      configured: {
        supabase: Boolean(orderStore),
        auth: Boolean(authService),
        razorpay: Boolean(razorpayClient),
        razorpayWebhook: config.razorpayWebhookConfigured,
        adminAllowlistCount: config.adminEmails.length,
      },
    });
  });

  // Authoritative catalog endpoint (with server delivery rules)
  app.get('/api/catalog', (req, res) => {
    res.json({
      outlet: {
        ...catalog.outlet,
        onlinePayments: catalog.outlet.onlinePayments !== false && Boolean(razorpayClient),
        deliveryFeeInr: catalog.outlet.deliveryFeeInr ?? config.deliveryFeeInr,
        freeDeliveryThresholdInr: catalog.outlet.freeDeliveryThresholdInr ?? config.freeDeliveryThresholdInr,
      },
      categories: catalog.categories.filter((category) => !category.state || category.state === 'available'),
      items: catalog.items.filter((item) => (!item.state || item.state === 'available') && item.categorySlugs.some((slug) => catalog.categories.some((category) => category.slug === slug && (!category.state || category.state === 'available')))),
      modifierGroups: catalog.modifierGroups,
      content: catalog.content,
      revision: siteStore?.get().revision || 0,
    });
  });

  // Create order (guest or signed-in customer)
  app.post('/api/orders', orderLimiter, optionalAuth, async (req, res, next) => {
    try {
      if (!orderStore) {
        return res.status(503).json({
          error: 'Order database is not configured yet. Please set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.',
          code: 'DB_NOT_CONFIGURED',
        });
      }

      const parsed = createOrderSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid order details.',
          code: 'VALIDATION_ERROR',
          details: formatZodError(parsed.error),
        });
      }

      const { customer, paymentMethod, items } = parsed.data;
      if (catalog.outlet.acceptingOrders === false) return res.status(409).json({ error: 'The bakery is not accepting orders right now.', code: 'STORE_CLOSED' });
      if ((paymentMethod === 'cod' && catalog.outlet.codEnabled === false) || (paymentMethod === 'online' && catalog.outlet.onlinePayments === false)) return res.status(409).json({ error: 'This payment method is currently unavailable.', code: 'PAYMENT_METHOD_DISABLED' });

      // Authoritative server-side catalog validation & pricing
      const priced = calculateAndValidateOrder(items, catalog, {
        deliveryFeeInr: catalog.outlet.deliveryFeeInr ?? config.deliveryFeeInr,
        freeDeliveryThresholdInr: catalog.outlet.freeDeliveryThresholdInr ?? config.freeDeliveryThresholdInr,
      });

      const orderNumber = generateOrderNumber();
      const userId = req.user?.id || null;
      const customerEmail = customer.email || (req.user?.email ? String(req.user.email).toLowerCase() : null);

      if (paymentMethod === 'cod') {
        const created = await orderStore.createOrder({
          orderNumber,
          userId,
          customerName: customer.name,
          customerPhone: customer.phone,
          customerEmail,
          deliveryAddress: customer.address,
          items: priced.items,
          currency: priced.currency,
          subtotalPaise: priced.subtotalPaise,
          deliveryFeePaise: priced.deliveryFeePaise,
          totalPaise: priced.totalPaise,
          subtotal: priced.subtotal,
          deliveryFee: priced.deliveryFee,
          total: priced.total,
          paymentMethod: 'cod',
          paymentStatus: 'cod_pending',
          orderStatus: 'placed',
        });

        return res.status(201).json({ order: created });
      }

      // Online payment via Razorpay
      if (!razorpayClient) {
        return res.status(503).json({
          error: 'Online payments are not configured yet. Please choose Cash on Delivery or configure Razorpay keys.',
          code: 'RAZORPAY_NOT_CONFIGURED',
        });
      }

      const rzpOrder = await razorpayClient.createOrder({
        amountPaise: priced.totalPaise,
        currency: 'INR',
        receipt: orderNumber,
        notes: {
          orderNumber,
          customerName: customer.name,
          customerPhone: customer.phone,
        },
      });

      const created = await orderStore.createOrder({
        orderNumber,
        userId,
        customerName: customer.name,
        customerPhone: customer.phone,
        customerEmail,
        deliveryAddress: customer.address,
        items: priced.items,
        currency: priced.currency,
        subtotalPaise: priced.subtotalPaise,
        deliveryFeePaise: priced.deliveryFeePaise,
        totalPaise: priced.totalPaise,
        subtotal: priced.subtotal,
        deliveryFee: priced.deliveryFee,
        total: priced.total,
        paymentMethod: 'online',
        paymentStatus: 'pending',
        orderStatus: 'pending_payment',
        razorpayOrderId: rzpOrder.id,
      });

      return res.status(201).json({
        order: created,
        razorpay: {
          keyId: razorpayClient.keyId,
          orderId: rzpOrder.id,
          amount: rzpOrder.amount,
          currency: rzpOrder.currency || 'INR',
        },
      });
    } catch (err) {
      if (err instanceof PricingError) {
        return res.status(err.status).json({ error: err.message, code: err.code });
      }
      return next(err);
    }
  });

  // Verify Razorpay checkout payment signature
  app.post('/api/payments/verify', verifyLimiter, optionalAuth, async (req, res, next) => {
    try {
      if (!orderStore) {
        return res.status(503).json({
          error: 'Order database is not configured on the server.',
          code: 'DB_NOT_CONFIGURED',
        });
      }
      if (!config.razorpayConfigured) {
        return res.status(503).json({
          error: 'Razorpay is not configured on the server.',
          code: 'RAZORPAY_NOT_CONFIGURED',
        });
      }

      const parsed = verifyPaymentSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid payment verification payload.',
          code: 'VALIDATION_ERROR',
          details: formatZodError(parsed.error),
        });
      }

      const {
        orderId,
        razorpay_order_id: razorpayOrderId,
        razorpay_payment_id: razorpayPaymentId,
        razorpay_signature: razorpaySignature,
      } = parsed.data;

      const order = await orderStore.getOrderById(orderId);
      if (!order) {
        return res.status(404).json({ error: 'Order not found.', code: 'ORDER_NOT_FOUND' });
      }

      if (order.userId && req.user && order.userId !== req.user.id) {
        return res.status(403).json({
          error: 'You are not authorized to verify this order.',
          code: 'FORBIDDEN',
        });
      }

      if (order.paymentMethod !== 'online') {
        return res.status(400).json({
          error: 'This order does not use online payment.',
          code: 'INVALID_PAYMENT_METHOD',
        });
      }

      if (order.razorpayOrderId !== razorpayOrderId) {
        return res.status(400).json({
          error: 'Payment order ID does not match this order.',
          code: 'ORDER_ID_MISMATCH',
        });
      }

      const signatureValid = verifyPaymentSignature({
        razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature,
        secret: config.razorpayKeySecret,
      });

      if (!signatureValid) {
        return res.status(400).json({
          error: 'Payment signature verification failed. Please contact the bakery if money was deducted.',
          code: 'INVALID_PAYMENT_SIGNATURE',
        });
      }

      // Idempotent success response if already verified/paid
      if (order.paymentStatus === 'paid') {
        if (order.razorpayPaymentId && order.razorpayPaymentId !== razorpayPaymentId) {
          return res.status(409).json({
            error: 'Order is already paid with a different payment reference.',
            code: 'PAYMENT_CONFLICT',
          });
        }
        return res.status(200).json({ order, verified: true, alreadyPaid: true });
      }

      const updated = await orderStore.updateOrder(order.id, {
        paymentStatus: 'paid',
        orderStatus: shouldMarkOrderPlacedOnPayment(order.orderStatus) ? 'placed' : order.orderStatus,
        razorpayPaymentId,
        razorpaySignature,
        paidAt: new Date().toISOString(),
      });

      return res.status(200).json({ order: updated, verified: true });
    } catch (err) {
      return next(err);
    }
  });

  // List authenticated customer's own orders
  app.get('/api/orders/me', requireAuth, async (req, res, next) => {
    try {
      if (!orderStore) {
        return res.status(503).json({
          error: 'Order database is not configured on the server.',
          code: 'DB_NOT_CONFIGURED',
        });
      }
      const orders = await orderStore.listOrdersByUserId(req.user.id);
      return res.json({ orders });
    } catch (err) {
      return next(err);
    }
  });

  // Admin: list all orders (optional ?status= and ?search=)
  app.get('/api/admin/orders', requireAdmin, async (req, res, next) => {
    try {
      if (!orderStore) {
        return res.status(503).json({
          error: 'Order database is not configured on the server.',
          code: 'DB_NOT_CONFIGURED',
        });
      }

      const status = typeof req.query.status === 'string' ? req.query.status.trim() : 'all';
      if (status !== 'all' && !ORDER_STATUSES.includes(status)) {
        return res.status(400).json({
          error: `Invalid status filter "${status}".`,
          code: 'INVALID_STATUS_FILTER',
        });
      }

      const search = typeof req.query.search === 'string' ? req.query.search.slice(0, 120) : '';
      const orders = await orderStore.listAllOrders({ status, search });
      return res.json({
        orders,
        admin: {
          email: req.user.email,
        },
      });
    } catch (err) {
      return next(err);
    }
  });

  // Admin: update fulfillment status with strict state transition checks
  app.patch('/api/admin/orders/:id/status', requireAdmin, async (req, res, next) => {
    try {
      if (!orderStore) {
        return res.status(503).json({
          error: 'Order database is not configured on the server.',
          code: 'DB_NOT_CONFIGURED',
        });
      }

      const idCheck = uuidParamSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        return res.status(400).json({ error: 'Invalid order ID.', code: 'INVALID_ORDER_ID' });
      }

      const bodyCheck = updateStatusSchema.safeParse(req.body);
      if (!bodyCheck.success) {
        return res.status(400).json({
          error: bodyCheck.error.issues[0]?.message || 'Invalid fulfillment status.',
          code: 'VALIDATION_ERROR',
          details: formatZodError(bodyCheck.error),
        });
      }

      const order = await orderStore.getOrderById(idCheck.data);
      if (!order) {
        return res.status(404).json({ error: 'Order not found.', code: 'ORDER_NOT_FOUND' });
      }

      const nextStatus = bodyCheck.data.status;
      if (order.orderStatus === nextStatus) {
        return res.status(200).json({ order, unchanged: true });
      }

      if (!canAdminTransition(order.orderStatus, nextStatus)) {
        return res.status(409).json({
          error: `Cannot move order from "${order.orderStatus}" to "${nextStatus}".`,
          code: 'INVALID_STATUS_TRANSITION',
          allowedTransitions: order.allowedTransitions,
        });
      }

      const updated = await orderStore.updateOrder(order.id, { orderStatus: nextStatus });
      return res.json({ order: updated });
    } catch (err) {
      return next(err);
    }
  });

  // 404 fallback
  app.use((req, res) => {
    res.status(404).json({ error: 'Route not found.', code: 'NOT_FOUND' });
  });

  // Centralized error handler
  app.use((err, req, res, _next) => {
    const status = err.status || (err.type === 'entity.parse.failed' ? 400 : 500);
    if (status >= 500 && config.nodeEnv !== 'test') {
      console.error('[backend error]', err.message);
    }
    res.status(status).json({
      error: status >= 500 ? 'Internal server error. Please try again later.' : err.message,
      code: err.code || (status >= 500 ? 'INTERNAL_ERROR' : 'BAD_REQUEST'),
    });
  });

  return app;
}

const app = createApp();
app.createApp = createApp;
app.generateOrderNumber = generateOrderNumber;

module.exports = app;
