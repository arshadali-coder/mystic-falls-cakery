const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

function isPlaceholder(value) {
  if (!value || typeof value !== 'string') return true;
  const trimmed = value.trim();
  if (!trimmed) return true;
  return (
    trimmed.includes('your-project-ref') ||
    trimmed.includes('your-supabase-') ||
    trimmed.includes('your_razorpay_') ||
    trimmed.includes('your_key_id') ||
    trimmed === 'changeme'
  );
}

function parseList(raw) {
  if (!raw || typeof raw !== 'string') return [];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function parsePositiveInt(raw, fallback) {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : fallback;
}

function loadConfig(env = process.env) {
  const supabaseUrl = env.SUPABASE_URL || '';
  const supabaseAnonKey = env.SUPABASE_ANON_KEY || '';
  const supabaseServiceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY || '';
  const razorpayKeyId = env.RAZORPAY_KEY_ID || '';
  const razorpayKeySecret = env.RAZORPAY_KEY_SECRET || '';
  const razorpayWebhookSecret = env.RAZORPAY_WEBHOOK_SECRET || '';

  const adminEmails = parseList(env.ADMIN_EMAILS)
    .map((e) => e.toLowerCase())
    .filter((e) => !e.endsWith('@example.com') || env.ALLOW_EXAMPLE_ADMIN_EMAILS === 'true');

  const corsOrigins = parseList(env.CORS_ORIGINS);

  return {
    port: parsePositiveInt(env.PORT, 5000),
    host: env.HOST || '0.0.0.0',
    dataDir: path.resolve(env.DATA_DIR || path.join(__dirname, '..', '.data')),
    localAdminEnabled: env.LOCAL_ADMIN_ENABLED === 'true' && env.NODE_ENV !== 'production',
    localAdminUsername: env.LOCAL_ADMIN_USERNAME || 'admin',
    localAdminPasswordHash: env.LOCAL_ADMIN_PASSWORD_HASH || '',
    nodeEnv: env.NODE_ENV || 'development',
    isProduction: env.NODE_ENV === 'production',
    corsOrigins: corsOrigins.length > 0 ? corsOrigins : ['http://localhost:3000', 'http://localhost:3001'],
    supabaseUrl,
    supabaseAnonKey,
    supabaseServiceRoleKey,
    supabaseConfigured: !isPlaceholder(supabaseUrl) && !isPlaceholder(supabaseServiceRoleKey),
    supabaseAuthConfigured: !isPlaceholder(supabaseUrl) && !isPlaceholder(supabaseAnonKey || supabaseServiceRoleKey),
    razorpayKeyId,
    razorpayKeySecret,
    razorpayWebhookSecret,
    razorpayConfigured: !isPlaceholder(razorpayKeyId) && !isPlaceholder(razorpayKeySecret),
    razorpayWebhookConfigured: !isPlaceholder(razorpayWebhookSecret),
    adminEmails,
    deliveryFeeInr: parsePositiveInt(env.DELIVERY_FEE_INR, 39),
    freeDeliveryThresholdInr: parsePositiveInt(env.FREE_DELIVERY_THRESHOLD_INR, 499),
  };
}

module.exports = {
  loadConfig,
  isPlaceholder,
  parseList,
};
