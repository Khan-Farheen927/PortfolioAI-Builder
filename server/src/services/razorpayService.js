import crypto from 'node:crypto';
import Razorpay from 'razorpay';
import { env, isRazorpayConfigured, isRazorpaySubscriptionConfigured } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * Genuine Razorpay Payment & Subscription Gateway Integration.
 *
 * Security invariants:
 *   1. `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` stay strictly on the
 *      server and are never serialized to responses or logs.
 *   2. Checkout verification uses constant-time HMAC-SHA256 signature checks:
 *        - Order flow:        HMAC_SHA256(order_id + "|" + payment_id, key_secret)
 *        - Subscription flow: HMAC_SHA256(payment_id + "|" + subscription_id, key_secret)
 *   3. Webhook verification computes HMAC_SHA256(rawBody, webhook_secret)
 *      against `x-razorpay-signature` using `crypto.timingSafeEqual`.
 *   4. Introductory ₹9 / 10-day offer:
 *        - When `RAZORPAY_PLAN_ID_MONTHLY` is configured AND the user explicitly
 *          consents to auto-renewal, creates a Razorpay Subscription starting
 *          10 days out (`start_at`) with an immediate ₹9 (`900` paise) upfront
 *          addon charge so Razorpay handles the mandate transparently.
 *        - When `RAZORPAY_PLAN_ID_MONTHLY` is not set (or recurring mandate is
 *          not selected), creates a fixed 10-day Razorpay Order for ₹9 with
 *          `autoRenew: false` so there are zero hidden recurring charges.
 */

const safeTimingEqualHex = (expectedHex, providedHex) => {
  if (!expectedHex || !providedHex) return false;
  const a = Buffer.from(String(expectedHex).trim(), 'utf8');
  const b = Buffer.from(String(providedHex).trim(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
};

/**
 * Calls Razorpay REST API directly when `RAZORPAY_API_BASE_URL` is overridden
 * (for deterministic integration testing against a local Razorpay stub), or
 * uses the official `razorpay` Node SDK against `https://api.razorpay.com`.
 */
const callRazorpayApi = async (method, path, payload) => {
  if (!isRazorpayConfigured()) {
    throw ApiError.serviceUnavailable(
      'Razorpay credentials are not configured on this server.',
      'BILLING_NOT_CONFIGURED'
    );
  }

  const customBase = env.razorpay.apiBaseUrl;
  if (customBase && !customBase.includes('api.razorpay.com')) {
    const auth = Buffer.from(`${env.razorpay.keyId}:${env.razorpay.keySecret}`).toString('base64');
    const res = await fetch(`${customBase}${path}`, {
      method,
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: payload ? JSON.stringify(payload) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const desc = data?.error?.description || `Razorpay API returned HTTP ${res.status}.`;
      throw new ApiError(502, desc, { code: 'PAYMENT_PROVIDER_ERROR' });
    }
    return data;
  }

  const instance = new Razorpay({
    key_id: env.razorpay.keyId,
    key_secret: env.razorpay.keySecret,
  });

  try {
    if (method === 'POST' && path === '/v1/orders') {
      return await instance.orders.create(payload);
    }
    if (method === 'GET' && path.startsWith('/v1/payments/')) {
      const paymentId = path.replace('/v1/payments/', '');
      return await instance.payments.fetch(paymentId);
    }
    if (method === 'POST' && path === '/v1/subscriptions') {
      return await instance.subscriptions.create(payload);
    }
    if (method === 'POST' && /^\/v1\/subscriptions\/[^/]+\/cancel$/.test(path)) {
      const subId = path.split('/')[3];
      return await instance.subscriptions.cancel(subId, Boolean(payload?.cancel_at_cycle_end));
    }
    throw new Error(`Unsupported Razorpay operation: ${method} ${path}`);
  } catch (err) {
    const desc =
      err?.error?.description ||
      err?.message ||
      'Unable to communicate with Razorpay right now. Please try again shortly.';
    throw new ApiError(502, 'PAYMENT_PROVIDER_ERROR', desc);
  }
};

export const createRazorpayOrder = async ({ amountPaise, currency = 'INR', receipt, notes = {} }) => {
  return callRazorpayApi('POST', '/v1/orders', {
    amount: amountPaise,
    currency,
    receipt,
    notes,
  });
};

export const createRazorpayIntroSubscription = async ({
  introAmountPaise,
  introDays,
  currency = 'INR',
  notes = {},
}) => {
  if (!isRazorpaySubscriptionConfigured()) {
    throw ApiError.serviceUnavailable(
      'Recurring Razorpay plan ID is not configured.',
      'SUBSCRIPTION_PLAN_NOT_CONFIGURED'
    );
  }
  const startAtSeconds = Math.floor(Date.now() / 1000) + introDays * 24 * 60 * 60;
  return callRazorpayApi('POST', '/v1/subscriptions', {
    plan_id: env.razorpay.planIdMonthly,
    total_count: 120, // up to 10 years of monthly cycles until cancelled
    quantity: 1,
    start_at: startAtSeconds,
    customer_notify: 1,
    addons: [
      {
        item: {
          name: `PortiAI Introductory Access (${introDays} days)`,
          amount: introAmountPaise,
          currency,
        },
      },
    ],
    notes,
  });
};

export const createRazorpayRecurringSubscription = async ({ interval, notes = {} }) => {
  const planId = interval === 'yearly' ? env.razorpay.planIdYearly : env.razorpay.planIdMonthly;
  if (!planId) {
    throw ApiError.serviceUnavailable(
      `Razorpay plan ID for ${interval} billing is not configured.`,
      'SUBSCRIPTION_PLAN_NOT_CONFIGURED'
    );
  }
  return callRazorpayApi('POST', '/v1/subscriptions', {
    plan_id: planId,
    total_count: interval === 'yearly' ? 10 : 120,
    quantity: 1,
    customer_notify: 1,
    notes,
  });
};

export const cancelRazorpaySubscriptionRemote = async (subscriptionId, { cancelAtCycleEnd = true } = {}) => {
  if (!subscriptionId || !isRazorpayConfigured()) return null;
  return callRazorpayApi('POST', `/v1/subscriptions/${subscriptionId}/cancel`, {
    cancel_at_cycle_end: cancelAtCycleEnd ? 1 : 0,
  });
};

export const fetchRazorpayPayment = async (paymentId) => {
  return callRazorpayApi('GET', `/v1/payments/${encodeURIComponent(paymentId)}`);
};

export const verifyRazorpayOrderSignature = ({ orderId, paymentId, signature }) => {
  if (!env.razorpay.keySecret || !orderId || !paymentId || !signature) return false;
  const expected = crypto
    .createHmac('sha256', env.razorpay.keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return safeTimingEqualHex(expected, signature);
};

export const verifyRazorpaySubscriptionSignature = ({ subscriptionId, paymentId, signature }) => {
  if (!env.razorpay.keySecret || !subscriptionId || !paymentId || !signature) return false;
  const expected = crypto
    .createHmac('sha256', env.razorpay.keySecret)
    .update(`${paymentId}|${subscriptionId}`)
    .digest('hex');
  return safeTimingEqualHex(expected, signature);
};

export const verifyRazorpayWebhookSignature = ({ rawBody, signature }) => {
  if (!env.razorpay.webhookSecret || !rawBody || !signature) return false;
  const expected = crypto
    .createHmac('sha256', env.razorpay.webhookSecret)
    .update(rawBody)
    .digest('hex');
  return safeTimingEqualHex(expected, signature);
};
