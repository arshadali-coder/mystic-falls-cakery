const { loadConfig } = require('./config');
const { createApp } = require('./app');

const config = loadConfig();
const app = createApp({ config });

app.listen(config.port, config.host, () => {
  console.log(`Mystic Falls Cakery API listening on http://localhost:${config.port}`);
  if (!config.supabaseConfigured) {
    console.warn(config.localAdminEnabled ? '[local] Orders and catalog edits use persistent local storage.' : '[warn] Supabase credentials missing or placeholder. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in user-backend/.env.');
  }
  if (!config.razorpayConfigured) {
    console.warn('[warn] Razorpay credentials missing or placeholder. Online payments will return 503 until configured.');
  }
  if (!config.razorpayWebhookConfigured) {
    console.warn('[warn] RAZORPAY_WEBHOOK_SECRET missing or placeholder. Webhook endpoint will return 503 until configured.');
  }
  if (config.adminEmails.length === 0) {
    console.warn(config.localAdminEnabled ? '[local] Password-protected owner access is enabled for loopback connections. Google admin access is not configured.' : '[warn] ADMIN_EMAILS allowlist is empty. Admin endpoints will deny access until configured.');
  }
});
