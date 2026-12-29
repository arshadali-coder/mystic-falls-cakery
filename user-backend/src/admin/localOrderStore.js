const fs = require('fs');
const { randomUUID } = require('crypto');
const { writeAtomic } = require('./siteStore');
const { getAllowedTransitions } = require('../orderStatus');
function createLocalOrderStore(file) {
  let state = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { orders: [], events: [] };
  const output = (o) => o ? JSON.parse(JSON.stringify({ ...o, razorpaySignature: undefined, allowedTransitions: getAllowedTransitions(o.orderStatus) })) : null;
  const commit = (next) => { writeAtomic(file, next); state = next; };
  return {
    async createOrder(input) {
      const now = new Date().toISOString();
      const order = { ...input, id: randomUUID(), customer: { name: input.customerName, phone: input.customerPhone, email: input.customerEmail, address: input.deliveryAddress }, createdAt: now, updatedAt: now };
      for (const key of ['customerName', 'customerPhone', 'customerEmail', 'deliveryAddress']) delete order[key];
      commit({ ...state, orders: [order, ...state.orders] }); return output(order);
    },
    async getOrderById(id) { return output(state.orders.find((o) => o.id === id)); },
    async getOrderByRazorpayOrderId(id) { return output(state.orders.find((o) => o.razorpayOrderId === id)); },
    async updateOrder(id, patch) {
      const order = state.orders.find((o) => o.id === id); if (!order) throw new Error('Order not found');
      const next = { ...order, ...patch, updatedAt: new Date().toISOString() };
      commit({ ...state, orders: state.orders.map((o) => o.id === id ? next : o) }); return output(next);
    },
    async listOrdersByUserId(id) { return state.orders.filter((o) => o.userId === id).map(output); },
    async listAllOrders({ status = 'all', search = '' } = {}) { return state.orders.filter((o) => (status === 'all' || o.orderStatus === status) && JSON.stringify([o.orderNumber, o.customer, o.items.map((i) => i.name)]).toLowerCase().includes(search.toLowerCase())).map(output); },
    async recordWebhookEvent({ provider = 'razorpay', eventId }) {
      const key = `${provider}:${eventId}`; if (state.events.includes(key)) return { inserted: false, duplicate: true };
      commit({ ...state, events: [...state.events, key] }); return { inserted: true, duplicate: false };
    },
  };
}
module.exports = { createLocalOrderStore };
