const { createClient } = require('@supabase/supabase-js');
const { getAllowedTransitions } = require('../orderStatus');

function mapOrderRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    orderNumber: row.order_number,
    userId: row.user_id,
    customer: {
      name: row.customer_name,
      phone: row.customer_phone,
      email: row.customer_email,
      address: row.delivery_address,
    },
    items: row.items,
    currency: row.currency,
    subtotalPaise: row.subtotal_paise,
    deliveryFeePaise: row.delivery_fee_paise,
    totalPaise: row.total_paise,
    subtotal: Number(row.subtotal),
    deliveryFee: Number(row.delivery_fee),
    total: Number(row.total),
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    orderStatus: row.order_status,
    allowedTransitions: getAllowedTransitions(row.order_status),
    razorpayOrderId: row.razorpay_order_id,
    razorpayPaymentId: row.razorpay_payment_id,
    paidAt: row.paid_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function createSupabaseOrderStore(config) {
  if (!config.supabaseConfigured) {
    return null;
  }

  const supabase = createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  return {
    async createOrder(orderInput) {
      const row = {
        order_number: orderInput.orderNumber,
        user_id: orderInput.userId || null,
        customer_name: orderInput.customerName,
        customer_phone: orderInput.customerPhone,
        customer_email: orderInput.customerEmail || null,
        delivery_address: orderInput.deliveryAddress,
        items: orderInput.items,
        currency: orderInput.currency,
        subtotal_paise: orderInput.subtotalPaise,
        delivery_fee_paise: orderInput.deliveryFeePaise,
        total_paise: orderInput.totalPaise,
        subtotal: orderInput.subtotal,
        delivery_fee: orderInput.deliveryFee,
        total: orderInput.total,
        payment_method: orderInput.paymentMethod,
        payment_status: orderInput.paymentStatus,
        order_status: orderInput.orderStatus,
        razorpay_order_id: orderInput.razorpayOrderId || null,
        razorpay_payment_id: orderInput.razorpayPaymentId || null,
        razorpay_signature: orderInput.razorpaySignature || null,
        paid_at: orderInput.paidAt || null,
      };

      const { data, error } = await supabase
        .from('orders')
        .insert(row)
        .select('*')
        .single();

      if (error) {
        const err = new Error(error.message || 'Failed to save order');
        err.code = error.code;
        throw err;
      }
      return mapOrderRow(data);
    },

    async getOrderById(id) {
      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (error) throw new Error(error.message || 'Failed to fetch order');
      return mapOrderRow(data);
    },

    async getOrderByRazorpayOrderId(razorpayOrderId) {
      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .eq('razorpay_order_id', razorpayOrderId)
        .maybeSingle();

      if (error) throw new Error(error.message || 'Failed to fetch order');
      return mapOrderRow(data);
    },

    async updateOrder(id, patch) {
      const dbPatch = {};
      if (patch.paymentStatus !== undefined) dbPatch.payment_status = patch.paymentStatus;
      if (patch.orderStatus !== undefined) dbPatch.order_status = patch.orderStatus;
      if (patch.razorpayOrderId !== undefined) dbPatch.razorpay_order_id = patch.razorpayOrderId;
      if (patch.razorpayPaymentId !== undefined) dbPatch.razorpay_payment_id = patch.razorpayPaymentId;
      if (patch.razorpaySignature !== undefined) dbPatch.razorpay_signature = patch.razorpaySignature;
      if (patch.paidAt !== undefined) dbPatch.paid_at = patch.paidAt;

      const { data, error } = await supabase
        .from('orders')
        .update(dbPatch)
        .eq('id', id)
        .select('*')
        .single();

      if (error) throw new Error(error.message || 'Failed to update order');
      return mapOrderRow(data);
    },

    async listOrdersByUserId(userId) {
      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(100);

      if (error) throw new Error(error.message || 'Failed to list customer orders');
      return (data || []).map(mapOrderRow);
    },

    async listAllOrders({ status, search } = {}) {
      let query = supabase
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(250);

      if (status && status !== 'all') {
        query = query.eq('order_status', status);
      }

      const { data, error } = await query;
      if (error) throw new Error(error.message || 'Failed to list orders');

      let orders = (data || []).map(mapOrderRow);
      if (search && search.trim()) {
        const q = search.trim().toLowerCase();
        orders = orders.filter((order) => {
          const hay = [
            order.orderNumber,
            order.customer?.name,
            order.customer?.phone,
            order.customer?.email,
            order.customer?.address,
            order.razorpayOrderId,
            order.razorpayPaymentId,
            ...(order.items || []).map((i) => i.name),
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          return hay.includes(q);
        });
      }
      return orders;
    },

    async recordWebhookEvent({ provider = 'razorpay', eventId, eventType, razorpayOrderId, razorpayPaymentId, payload }) {
      const { error } = await supabase
        .from('webhook_events')
        .insert({
          provider,
          event_id: eventId,
          event_type: eventType,
          razorpay_order_id: razorpayOrderId || null,
          razorpay_payment_id: razorpayPaymentId || null,
          payload,
        });

      if (error) {
        if (error.code === '23505') {
          return { inserted: false, duplicate: true };
        }
        throw new Error(error.message || 'Failed to record webhook event');
      }
      return { inserted: true, duplicate: false };
    },
  };
}

module.exports = {
  mapOrderRow,
  createSupabaseOrderStore,
};
