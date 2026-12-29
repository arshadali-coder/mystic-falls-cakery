const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const request = require('supertest');

const { createApp } = require('../src/createApp');
const { loadCatalog, calculateAndValidateOrder, PricingError } = require('../src/catalog');
const { getAllowedTransitions } = require('../src/orderStatus');
const { computePaymentSignature, computeWebhookSignature } = require('../src/services/razorpay');

const TEST_SECRET = 'test_rzp_key_secret_123456';
const TEST_WEBHOOK_SECRET = 'test_rzp_webhook_secret_654321';

function createTestConfig(overrides = {}) {
  return {
    port: 0,
    nodeEnv: 'test',
    isProduction: false,
    corsOrigins: ['http://localhost:3000', 'http://localhost:3001'],
    supabaseUrl: 'https://test.supabase.co',
    supabaseAnonKey: 'test-anon',
    supabaseServiceRoleKey: 'test-service',
    supabaseConfigured: true,
    supabaseAuthConfigured: true,
    razorpayKeyId: 'rzp_test_12345',
    razorpayKeySecret: TEST_SECRET,
    razorpayWebhookSecret: TEST_WEBHOOK_SECRET,
    razorpayConfigured: true,
    razorpayWebhookConfigured: true,
    adminEmails: ['admin@mysticfalls.in'],
    deliveryFeeInr: 39,
    freeDeliveryThresholdInr: 499,
    ...overrides,
  };
}

function createInMemoryStore() {
  const orders = new Map();
  const webhookEvents = new Set();

  const withTransitions = (order) => ({
    ...order,
    allowedTransitions: getAllowedTransitions(order.orderStatus),
  });

  return {
    _orders: orders,
    async createOrder(input) {
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const order = {
        id,
        orderNumber: input.orderNumber,
        userId: input.userId || null,
        customer: {
          name: input.customerName,
          phone: input.customerPhone,
          email: input.customerEmail || null,
          address: input.deliveryAddress,
        },
        items: input.items,
        currency: input.currency,
        subtotalPaise: input.subtotalPaise,
        deliveryFeePaise: input.deliveryFeePaise,
        totalPaise: input.totalPaise,
        subtotal: input.subtotal,
        deliveryFee: input.deliveryFee,
        total: input.total,
        paymentMethod: input.paymentMethod,
        paymentStatus: input.paymentStatus,
        orderStatus: input.orderStatus,
        razorpayOrderId: input.razorpayOrderId || null,
        razorpayPaymentId: input.razorpayPaymentId || null,
        paidAt: input.paidAt || null,
        createdAt: now,
        updatedAt: now,
      };
      orders.set(id, order);
      return withTransitions(order);
    },
    async getOrderById(id) {
      const o = orders.get(id);
      return o ? withTransitions(o) : null;
    },
    async getOrderByRazorpayOrderId(rzpOrderId) {
      for (const o of orders.values()) {
        if (o.razorpayOrderId === rzpOrderId) return withTransitions(o);
      }
      return null;
    },
    async updateOrder(id, patch) {
      const existing = orders.get(id);
      if (!existing) throw new Error('Order not found');
      const updated = {
        ...existing,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      orders.set(id, updated);
      return withTransitions(updated);
    },
    async listOrdersByUserId(userId) {
      return [...orders.values()]
        .filter((o) => o.userId === userId)
        .reverse()
        .map(withTransitions);
    },
    async listAllOrders({ status, search } = {}) {
      let list = [...orders.values()].reverse().map(withTransitions);
      if (status && status !== 'all') {
        list = list.filter((o) => o.orderStatus === status);
      }
      if (search) {
        const q = search.toLowerCase();
        list = list.filter((o) =>
          [o.orderNumber, o.customer.name, o.customer.phone]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
            .includes(q)
        );
      }
      return list;
    },
    async recordWebhookEvent({ provider = 'razorpay', eventId }) {
      const key = `${provider}:${eventId}`;
      if (webhookEvents.has(key)) return { inserted: false, duplicate: true };
      webhookEvents.add(key);
      return { inserted: true, duplicate: false };
    },
  };
}

function createFakeRazorpay() {
  let seq = 1;
  return {
    keyId: 'rzp_test_12345',
    calls: [],
    async createOrder({ amountPaise, currency, receipt, notes }) {
      this.calls.push({ amountPaise, currency, receipt, notes });
      return {
        id: `order_test_${seq++}`,
        amount: amountPaise,
        currency,
        receipt,
      };
    },
  };
}

const USERS = {
  'customer-token': {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'customer@gmail.com',
    email_confirmed_at: '2026-01-01T00:00:00Z',
  },
  'other-token': {
    id: '22222222-2222-4222-8222-222222222222',
    email: 'other@gmail.com',
    email_confirmed_at: '2026-01-01T00:00:00Z',
  },
  'admin-token': {
    id: '99999999-9999-4999-8999-999999999999',
    email: 'Admin@MysticFalls.in',
    email_confirmed_at: '2026-01-01T00:00:00Z',
  },
  'unverified-admin-token': {
    id: '88888888-8888-4888-8888-888888888888',
    email: 'admin@mysticfalls.in',
    email_confirmed_at: null,
  },
};

function createFakeAuth() {
  return {
    async getUserFromToken(token) {
      return USERS[token] || null;
    },
  };
}

function getSampleItems(catalog) {
  const simpleItem = catalog.items.find((i) => !i.isCustomizable && i.basePrice >= 50 && i.basePrice < 499);
  const nestedItem = catalog.items.find((i) =>
    (i.groups || []).some((g) => (g.options || []).some((o) => o.groups && o.groups.length > 0))
  );
  const topGroup = nestedItem.groups[0];
  const topOpt = topGroup.options[0];
  const nestedGroup = topOpt.groups[0];
  const nestedOpt = nestedGroup.options[0];
  const modGroupId = (nestedOpt.modifierGroupIds || [])[0];
  const modGroup = catalog.modifierGroups[modGroupId];
  const modItem = modGroup.items[0];
  return { simpleItem, nestedItem, topGroup, topOpt, nestedGroup, nestedOpt, modGroupId, modGroup, modItem };
}

describe('Backend pricing validation', () => {
  const catalog = loadCatalog();
  const sample = getSampleItems(catalog);

  it('recalculates nested variants and modifiers authoritatively from catalog', () => {
    const priced = calculateAndValidateOrder(
      [
        {
          itemId: sample.nestedItem.id,
          qty: 2,
          // Client-supplied fake prices must be completely ignored
          unitPrice: 1,
          lineTotal: 2,
          selectedVariants: {
            [sample.topGroup.id]: sample.topOpt.id,
            [sample.nestedGroup.id]: sample.nestedOpt.id,
          },
          addons: [{ groupId: sample.modGroupId, id: sample.modItem.id, price: 0 }],
          note: 'Happy Birthday!',
        },
      ],
      catalog
    );

    const expectedUnit = sample.nestedOpt.price + sample.modItem.price;
    const expectedSub = expectedUnit * 2;
    const expectedFee = expectedSub >= 499 ? 0 : 39;

    assert.equal(priced.items[0].unitPrice, expectedUnit);
    assert.equal(priced.items[0].lineTotal, expectedSub);
    assert.equal(priced.subtotal, expectedSub);
    assert.equal(priced.deliveryFee, expectedFee);
    assert.equal(priced.total, expectedSub + expectedFee);
    assert.equal(priced.totalPaise, (expectedSub + expectedFee) * 100);
    assert.equal(priced.items[0].note, 'Happy Birthday!');
  });

  it('applies ₹39 delivery fee below ₹499 and free delivery at/above ₹499', () => {
    const low = calculateAndValidateOrder([{ itemId: sample.simpleItem.id, qty: 1 }], catalog);
    assert.equal(low.deliveryFee, 39);

    const qtyForFree = Math.ceil(499 / sample.simpleItem.basePrice);
    const high = calculateAndValidateOrder([{ itemId: sample.simpleItem.id, qty: qtyForFree }], catalog);
    assert.equal(high.deliveryFee, 0);
  });

  it('rejects missing variant selection, unknown modifier, and duplicate add-on', () => {
    assert.throws(
      () => calculateAndValidateOrder([{ itemId: sample.nestedItem.id, qty: 1 }], catalog),
      (err) => err instanceof PricingError && err.code === 'MISSING_VARIANT_SELECTION'
    );

    assert.throws(
      () =>
        calculateAndValidateOrder(
          [
            {
              itemId: sample.simpleItem.id,
              qty: 1,
              addons: [{ groupId: sample.modGroupId, id: sample.modItem.id }],
            },
          ],
          catalog
        ),
      (err) => err instanceof PricingError && err.code === 'DISALLOWED_ADDON_GROUP'
    );

    assert.throws(
      () =>
        calculateAndValidateOrder(
          [
            {
              itemId: sample.nestedItem.id,
              qty: 1,
              selectedVariants: {
                [sample.topGroup.id]: sample.topOpt.id,
                [sample.nestedGroup.id]: sample.nestedOpt.id,
              },
              addons: [
                { groupId: sample.modGroupId, id: sample.modItem.id },
                { groupId: sample.modGroupId, id: sample.modItem.id },
              ],
            },
          ],
          catalog
        ),
      (err) => err instanceof PricingError && err.code === 'ADDON_LIMIT_EXCEEDED'
    );
  });

  it('rejects orders below minimum order amount and unavailable items', () => {
    const customCatalog = structuredClone(catalog);
    customCatalog.outlet.minOrderAmount = 5000;
    assert.throws(
      () => calculateAndValidateOrder([{ itemId: sample.simpleItem.id, qty: 1 }], customCatalog),
      (err) => err instanceof PricingError && err.code === 'BELOW_MIN_ORDER'
    );

    const unavailableCatalog = structuredClone(catalog);
    unavailableCatalog.items.find((i) => i.id === sample.simpleItem.id).state = 'unavailable';
    assert.throws(
      () => calculateAndValidateOrder([{ itemId: sample.simpleItem.id, qty: 1 }], unavailableCatalog),
      (err) => err instanceof PricingError && err.code === 'ITEM_UNAVAILABLE' && err.status === 409
    );
  });
});

describe('Orders, Razorpay payments, webhooks, and admin RBAC', () => {
  const catalog = loadCatalog();
  const sample = getSampleItems(catalog);

  function setup() {
    const store = createInMemoryStore();
    const razorpay = createFakeRazorpay();
    const app = createApp({
      config: createTestConfig(),
      catalog,
      orderStore: store,
      razorpayClient: razorpay,
      authService: createFakeAuth(),
      disableRateLimit: true,
    });
    return { app, store, razorpay };
  }

  it('handles guest COD checkout and ignores tampered prices', async () => {
    const { app } = setup();
    const res = await request(app)
      .post('/api/orders')
      .send({
        customer: {
          name: 'Aarav Sharma',
          phone: '+91 98765 43210',
          email: '',
          address: 'B-12, Delta 1, Greater Noida 201310',
        },
        paymentMethod: 'cod',
        items: [{ itemId: sample.simpleItem.id, qty: 1, unitPrice: 1 }],
        total: 1,
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.order.paymentMethod, 'cod');
    assert.equal(res.body.order.paymentStatus, 'cod_pending');
    assert.equal(res.body.order.orderStatus, 'placed');
    assert.equal(res.body.order.subtotal, sample.simpleItem.basePrice);
    assert.equal(res.body.order.deliveryFee, 39);
    assert.equal(res.body.order.total, sample.simpleItem.basePrice + 39);
    assert.match(res.body.order.orderNumber, /^MFC-\d{8}-[A-F0-9]{6}$/);
  });

  it('creates online order and verifies valid vs invalid Razorpay signatures', async () => {
    const { app, razorpay } = setup();
    const createRes = await request(app)
      .post('/api/orders')
      .set('Authorization', 'Bearer customer-token')
      .send({
        customer: {
          name: 'Neha Verma',
          phone: '9876543210',
          address: 'Flat 404, Alpha 2, Greater Noida',
        },
        paymentMethod: 'online',
        items: [{ itemId: sample.simpleItem.id, qty: 2 }],
      });

    assert.equal(createRes.status, 201);
    const { order, razorpay: rzpPayload } = createRes.body;
    assert.equal(order.orderStatus, 'pending_payment');
    assert.equal(order.paymentStatus, 'pending');
    assert.equal(rzpPayload.currency, 'INR');
    assert.equal(rzpPayload.amount, order.totalPaise);
    assert.equal(razorpay.calls.length, 1);

    // Invalid signature must fail
    const badVerify = await request(app).post('/api/payments/verify').send({
      orderId: order.id,
      razorpay_order_id: rzpPayload.orderId,
      razorpay_payment_id: 'pay_test_1',
      razorpay_signature: 'deadbeef'.repeat(8),
    });
    assert.equal(badVerify.status, 400);
    assert.equal(badVerify.body.code, 'INVALID_PAYMENT_SIGNATURE');

    // Wrong user cannot verify another customer's order
    const forbiddenVerify = await request(app)
      .post('/api/payments/verify')
      .set('Authorization', 'Bearer other-token')
      .send({
        orderId: order.id,
        razorpay_order_id: rzpPayload.orderId,
        razorpay_payment_id: 'pay_test_1',
        razorpay_signature: computePaymentSignature(rzpPayload.orderId, 'pay_test_1', TEST_SECRET),
      });
    assert.equal(forbiddenVerify.status, 403);

    // Valid signature marks paid & placed
    const validSig = computePaymentSignature(rzpPayload.orderId, 'pay_test_1', TEST_SECRET);
    const okVerify = await request(app)
      .post('/api/payments/verify')
      .set('Authorization', 'Bearer customer-token')
      .send({
        orderId: order.id,
        razorpay_order_id: rzpPayload.orderId,
        razorpay_payment_id: 'pay_test_1',
        razorpay_signature: validSig,
      });
    assert.equal(okVerify.status, 200);
    assert.equal(okVerify.body.order.paymentStatus, 'paid');
    assert.equal(okVerify.body.order.orderStatus, 'placed');

    // Idempotent repeat verification
    const repeatVerify = await request(app).post('/api/payments/verify').send({
      orderId: order.id,
      razorpay_order_id: rzpPayload.orderId,
      razorpay_payment_id: 'pay_test_1',
      razorpay_signature: validSig,
    });
    assert.equal(repeatVerify.status, 200);
    assert.equal(repeatVerify.body.alreadyPaid, true);
  });

  it('verifies webhooks, enforces idempotency, and never overwrites paid orders on failure', async () => {
    const { app, store } = setup();
    const createRes = await request(app).post('/api/orders').send({
      customer: {
        name: 'Kabir Mehta',
        phone: '9988776655',
        address: 'House 21, Beta 2, Greater Noida',
      },
      paymentMethod: 'online',
      items: [{ itemId: sample.simpleItem.id, qty: 1 }],
    });
    const { order, razorpay: rzpPayload } = createRes.body;

    const capturedBody = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_webhook_1',
            order_id: rzpPayload.orderId,
            amount: order.totalPaise,
            currency: 'INR',
          },
        },
      },
    });

    // Bad webhook signature rejected
    const badRes = await request(app)
      .post('/api/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', '00'.repeat(32))
      .send(capturedBody);
    assert.equal(badRes.status, 400);

    // Valid webhook processes order
    const sig = computeWebhookSignature(capturedBody, TEST_WEBHOOK_SECRET);
    const okRes = await request(app)
      .post('/api/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', sig)
      .set('x-razorpay-event-id', 'evt_captured_1')
      .send(capturedBody);
    assert.equal(okRes.status, 200);
    assert.equal(okRes.body.status, 'processed');
    assert.equal((await store.getOrderById(order.id)).paymentStatus, 'paid');

    // Duplicate webhook returns idempotent duplicate
    const dupRes = await request(app)
      .post('/api/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', sig)
      .set('x-razorpay-event-id', 'evt_captured_1')
      .send(capturedBody);
    assert.equal(dupRes.status, 200);
    assert.equal(dupRes.body.status, 'duplicate');
    assert.equal(dupRes.body.idempotent, true);

    // Late payment.failed must not overwrite paid order
    const failedBody = JSON.stringify({
      event: 'payment.failed',
      payload: {
        payment: {
          entity: {
            id: 'pay_webhook_fail',
            order_id: rzpPayload.orderId,
            amount: order.totalPaise,
            currency: 'INR',
          },
        },
      },
    });
    const failedSig = computeWebhookSignature(failedBody, TEST_WEBHOOK_SECRET);
    const failRes = await request(app)
      .post('/api/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', failedSig)
      .set('x-razorpay-event-id', 'evt_failed_late')
      .send(failedBody);
    assert.equal(failRes.status, 200);
    assert.equal((await store.getOrderById(order.id)).paymentStatus, 'paid');
  });

  it('rejects customer order listing without auth and isolates user orders', async () => {
    const { app } = setup();
    const unauth = await request(app).get('/api/orders/me');
    assert.equal(unauth.status, 401);

    await request(app)
      .post('/api/orders')
      .set('Authorization', 'Bearer customer-token')
      .send({
        customer: { name: 'Customer One', phone: '9000000001', address: 'Delta 1, Greater Noida 201310' },
        paymentMethod: 'cod',
        items: [{ itemId: sample.simpleItem.id, qty: 1 }],
      });
    await request(app)
      .post('/api/orders')
      .set('Authorization', 'Bearer other-token')
      .send({
        customer: { name: 'Customer Two', phone: '9000000002', address: 'Alpha 2, Greater Noida 201310' },
        paymentMethod: 'cod',
        items: [{ itemId: sample.simpleItem.id, qty: 1 }],
      });

    const res = await request(app).get('/api/orders/me').set('Authorization', 'Bearer customer-token');
    assert.equal(res.status, 200);
    assert.equal(res.body.orders.length, 1);
    assert.equal(res.body.orders[0].customer.name, 'Customer One');
  });

  it('enforces admin email allowlist and valid fulfillment transitions', async () => {
    const { app } = setup();
    const createRes = await request(app).post('/api/orders').send({
      customer: { name: 'Riya Gupta', phone: '9123456789', address: 'Jaypee Greens, Greater Noida' },
      paymentMethod: 'cod',
      items: [{ itemId: sample.simpleItem.id, qty: 1 }],
    });
    const orderId = createRes.body.order.id;

    // Unauthenticated -> 401
    assert.equal((await request(app).get('/api/admin/orders')).status, 401);
    // Regular customer -> 403
    assert.equal(
      (await request(app).get('/api/admin/orders').set('Authorization', 'Bearer customer-token')).status,
      403
    );
    // Unverified email even if in allowlist -> 403
    assert.equal(
      (await request(app).get('/api/admin/orders').set('Authorization', 'Bearer unverified-admin-token')).status,
      403
    );

    // Allowlisted admin (case-insensitive) -> 200
    const listRes = await request(app).get('/api/admin/orders').set('Authorization', 'Bearer admin-token');
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.orders.length, 1);

    // Invalid transition placed -> delivered -> 409
    const badJump = await request(app)
      .patch(`/api/admin/orders/${orderId}/status`)
      .set('Authorization', 'Bearer admin-token')
      .send({ status: 'delivered' });
    assert.equal(badJump.status, 409);

    // Valid chain placed -> confirmed -> preparing -> out_for_delivery -> delivered
    for (const nextStatus of ['confirmed', 'preparing', 'out_for_delivery', 'delivered']) {
      const patchRes = await request(app)
        .patch(`/api/admin/orders/${orderId}/status`)
        .set('Authorization', 'Bearer admin-token')
        .send({ status: nextStatus });
      assert.equal(patchRes.status, 200);
      assert.equal(patchRes.body.order.orderStatus, nextStatus);
    }
  });

  it('starts cleanly and reports 503 gracefully with placeholder config', async () => {
    const app = createApp({
      config: createTestConfig({
        supabaseConfigured: false,
        supabaseAuthConfigured: false,
        razorpayConfigured: false,
        razorpayWebhookConfigured: false,
        adminEmails: [],
      }),
      catalog,
      orderStore: null,
      razorpayClient: null,
      authService: null,
      disableRateLimit: true,
    });

    const health = await request(app).get('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.body.configured.supabase, false);
    assert.equal(health.body.configured.razorpay, false);

    const createRes = await request(app).post('/api/orders').send({
      customer: { name: 'Guest', phone: '9876543210', address: 'Delta 1, Greater Noida 201310' },
      paymentMethod: 'cod',
      items: [{ itemId: sample.simpleItem.id, qty: 1 }],
    });
    assert.equal(createRes.status, 503);
  });
});
