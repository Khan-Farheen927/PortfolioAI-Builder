import dotenv from 'dotenv';

dotenv.config();

const bool = (value, fallback = false) => {
  if (value === undefined) return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
};

const required = (name, fallback) => {
  const value = process.env[name];
  if (value && value.trim() !== '') return value.trim();
  return fallback;
};

const NODE_ENV = required('NODE_ENV', 'development');
const isProduction = NODE_ENV === 'production';

/** Deployed frontends that must always be able to reach this API. */
const PRODUCTION_CLIENT_URLS = ['https://portiai-frontend.onrender.com'];

/** Local dev servers (Vite dev + `vite preview`). */
const DEVELOPMENT_CLIENT_URLS = ['http://localhost:5173', 'http://localhost:4173'];

const SESSION_SECRET = required('SESSION_SECRET', isProduction ? '' : 'dev-only-insecure-secret-change-me');

if (isProduction && (!SESSION_SECRET || SESSION_SECRET.length < 32)) {
  // Fail fast: never run production with a missing/weak signing secret.
  throw new Error('SESSION_SECRET must be set to a random string of at least 32 characters in production.');
}

export const env = {
  nodeEnv: NODE_ENV,
  isProduction,
  port: Number(required('PORT', '5000')),
  mongoUri: required('MONGODB_URI', ''),
  /**
   * Local development only: when no MONGODB_URI is configured, the server can
   * start a real (embedded) MongoDB server on this machine instead of
   * silently falling back to mock data. Never enabled in production.
   */
  useLocalMongo: bool(process.env.USE_LOCAL_MONGO, false),
  localMongoPath: required('LOCAL_MONGO_PATH', '.data/mongodb'),
  sessionSecret: SESSION_SECRET,
  /**
   * Browser origins allowed to call the API with credentials.
   */
  clientUrls: [
    ...new Set([
      ...required('CLIENT_URL', '')
        .split(',')
        .map((value) => value.trim().replace(/\/$/, ''))
        .filter(Boolean),
      ...PRODUCTION_CLIENT_URLS,
      ...(isProduction ? [] : DEVELOPMENT_CLIENT_URLS),
    ]),
  ],
  gemini: {
    apiKey: required('GEMINI_API_KEY', ''),
    model: required('GEMINI_MODEL', 'gemini-2.5-flash'),
    apiBaseUrl: required('GEMINI_API_BASE_URL', 'https://generativelanguage.googleapis.com'),
    timeoutMs: Number(required('GEMINI_TIMEOUT_MS', '25000')),
    dailyRequestCap: Number(required('AI_DAILY_REQUEST_CAP', '200')),
    freeDailyRequestCap: Number(required('AI_FREE_DAILY_REQUEST_CAP', '25')),
  },
  cookieName: 'portiai_session',
  sessionDays: Number(required('SESSION_DAYS', '7')),
  /**
   * Optional secure administrator bootstrap configuration.
   * Never uses hardcoded credentials; only provisions an admin if explicitly
   * configured through environment variables or `scripts/manage-admin.mjs`.
   */
  admin: {
    get bootstrapEmail() {
      return required('ADMIN_BOOTSTRAP_EMAIL', '').toLowerCase();
    },
    get bootstrapPassword() {
      return required('ADMIN_BOOTSTRAP_PASSWORD', '');
    },
    get bootstrapName() {
      return required('ADMIN_BOOTSTRAP_NAME', 'PortiAI Administrator');
    },
  },
  /**
   * Razorpay official payment gateway configuration.
   *
   * Read dynamically via helpers as well so automated tests can configure keys
   * without restarting the Node process. Secrets are NEVER sent to the client.
   */
  razorpay: {
    get keyId() {
      return required('RAZORPAY_KEY_ID', '');
    },
    get keySecret() {
      return required('RAZORPAY_KEY_SECRET', '');
    },
    get webhookSecret() {
      return required('RAZORPAY_WEBHOOK_SECRET', '');
    },
    get planIdMonthly() {
      return required('RAZORPAY_PLAN_ID_MONTHLY', '');
    },
    get planIdYearly() {
      return required('RAZORPAY_PLAN_ID_YEARLY', '');
    },
    get apiBaseUrl() {
      return required('RAZORPAY_API_BASE_URL', 'https://api.razorpay.com/v1');
    },
  },
  /**
   * Legacy hosted-checkout / webhook billing configuration (preserved for
   * backwards compatibility).
   */
  billing: {
    get webhookSecret() {
      return required('BILLING_WEBHOOK_SECRET', '');
    },
    get checkoutUrlMonthly() {
      return required('BILLING_CHECKOUT_URL_MONTHLY', '');
    },
    get checkoutUrlYearly() {
      return required('BILLING_CHECKOUT_URL_YEARLY', '');
    },
  },
};

/** True when genuine Razorpay API credentials are configured on the server. */
export const isRazorpayConfigured = () =>
  Boolean(env.razorpay.keyId && env.razorpay.keySecret);

/** True when Razorpay Subscriptions API plan IDs are configured. */
export const isRazorpaySubscriptionConfigured = (interval = 'monthly') => {
  if (!isRazorpayConfigured()) return false;
  if (interval === 'yearly') return Boolean(env.razorpay.planIdYearly);
  return Boolean(env.razorpay.planIdMonthly);
};

/**
 * Development-only self-service upgrade switch.
 *
 * Read at call time (not at import) so tests and local runs can toggle it,
 * disabled automatically when genuine Razorpay credentials are configured, and
 * hard-disabled in production no matter what the environment says.
 */
export const isDevUpgradeEnabled = () => {
  if (env.isProduction) return false;
  if (isRazorpayConfigured()) return false;
  return !['0', 'false', 'off', 'no'].includes(String(process.env.BILLING_DEV_UPGRADE ?? 'true').toLowerCase());
};

/** True when either Razorpay or a hosted checkout URL is configured. */
export const isCheckoutConfigured = () =>
  isRazorpayConfigured() || Boolean(env.billing.checkoutUrlMonthly || env.billing.checkoutUrlYearly);

export const checkoutUrlFor = (interval) =>
  (interval === 'yearly' ? env.billing.checkoutUrlYearly : env.billing.checkoutUrlMonthly) || '';

export const isGeminiConfigured = () => Boolean(env.gemini.apiKey);
