import { api, ApiError } from './api.js';

const RAZORPAY_CHECKOUT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';

let razorpayScriptPromise = null;

/**
 * Dynamically loads Razorpay's official Checkout.js SDK only when needed.
 */
export const loadRazorpayCheckoutScript = () => {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (razorpayScriptPromise) return razorpayScriptPromise;

  razorpayScriptPromise = new Promise((resolve) => {
    const existing = document.querySelector(`script[src="${RAZORPAY_CHECKOUT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)));
      existing.addEventListener('error', () => {
        razorpayScriptPromise = null;
        resolve(false);
      });
      return;
    }

    const script = document.createElement('script');
    script.src = RAZORPAY_CHECKOUT_SRC;
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => {
      razorpayScriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });

  return razorpayScriptPromise;
};

/**
 * Opens Razorpay Checkout modal for an order or subscription created on the
 * server, then resolves ONLY after the backend verifies the HMAC signature.
 */
export const openRazorpayModalAndVerify = async (checkoutSession) => {
  const loaded = await loadRazorpayCheckoutScript();
  if (!loaded || typeof window.Razorpay !== 'function') {
    throw new ApiError(
      'Unable to load Razorpay Checkout right now. Check your network connection or disable script blockers and try again.',
      { status: 503, code: 'RAZORPAY_SCRIPT_BLOCKED' }
    );
  }

  const key = checkoutSession.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID;
  if (!key) {
    throw new ApiError('Razorpay public key is missing from checkout configuration.', {
      status: 503,
      code: 'BILLING_NOT_CONFIGURED',
    });
  }

  return new Promise((resolve, reject) => {
    let settled = false;

    const options = {
      key,
      name: 'PortiAI',
      description:
        checkoutSession.interval === 'intro'
          ? 'PortiAI Introductory Premium Access'
          : checkoutSession.interval === 'yearly'
            ? 'PortiAI Yearly Premium Membership'
            : 'PortiAI Monthly Premium Membership',
      currency: checkoutSession.currency || 'INR',
      prefill: {
        name: checkoutSession.prefill?.name || '',
        email: checkoutSession.prefill?.email || '',
      },
      theme: {
        color: '#e8b45a',
      },
      ...(checkoutSession.razorpayMode === 'subscription'
        ? { subscription_id: checkoutSession.subscriptionId }
        : {
            order_id: checkoutSession.orderId,
            amount: checkoutSession.amountPaise,
          }),
      handler: async (response) => {
        settled = true;
        try {
          const verified = await api.post('/subscription/verify', {
            razorpay_order_id: response.razorpay_order_id || checkoutSession.orderId,
            razorpay_subscription_id:
              response.razorpay_subscription_id || checkoutSession.subscriptionId,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature,
            interval: checkoutSession.interval,
          });
          resolve({ mode: 'verified', ...verified });
        } catch (verifyError) {
          reject(verifyError);
        }
      },
      modal: {
        ondismiss: async () => {
          if (settled) return;
          settled = true;
          try {
            await api.post('/subscription/payment-failed', {
              razorpay_order_id: checkoutSession.orderId,
              razorpay_subscription_id: checkoutSession.subscriptionId,
              reason: 'cancelled',
            });
          } catch {
            /* ignore telemetry error on modal dismiss */
          }
          resolve({ mode: 'cancelled', interval: checkoutSession.interval });
        },
      },
    };

    const instance = new window.Razorpay(options);
    instance.on('payment.failed', async (failureEvent) => {
      if (settled) return;
      settled = true;
      const errMeta = failureEvent?.error || {};
      try {
        await api.post('/subscription/payment-failed', {
          razorpay_order_id: checkoutSession.orderId,
          razorpay_subscription_id: checkoutSession.subscriptionId,
          razorpay_payment_id: errMeta.metadata?.payment_id,
          reason: 'failed',
          code: errMeta.code || 'PAYMENT_FAILED',
          description: errMeta.description || 'Payment failed at gateway.',
        });
      } catch {
        /* ignore recording failure */
      }
      reject(
        new ApiError(
          errMeta.description || 'Payment could not be completed. Your account was not charged.',
          { status: 400, code: errMeta.code || 'PAYMENT_FAILED' }
        )
      );
    });

    instance.open();
  });
};

export const subscriptionService = {
  /** Entitlements + usage + recent payments for the signed-in user. */
  status: () => api.get('/subscription'),
  /** Public pricing (plans, tiers, amounts, gateway status). */
  plans: () => api.get('/subscription/plans'),
  /** Full payment history for the signed-in user. */
  payments: () => api.get('/subscription/payments'),
  /**
   * Start an upgrade (Razorpay order/subscription, hosted URL, or standalone Demo Payment).
   * Never forwards client-side price/amount/currency fields — the backend resolves
   * plan pricing exclusively from `server/src/config/pricing.js`.
   */
  checkout: (interval = 'monthly', options = {}) =>
    api.post('/subscription/checkout', {
      interval,
      ...(options.consentAccepted !== undefined
        ? { consentAccepted: Boolean(options.consentAccepted) }
        : {}),
      ...(options.autoRenew !== undefined ? { autoRenew: Boolean(options.autoRenew) } : {}),
      ...(options.forceExtend !== undefined ? { forceExtend: Boolean(options.forceExtend) } : {}),
      ...(options.simulateFailure !== undefined
        ? { simulateFailure: Boolean(options.simulateFailure) }
        : {}),
    }),
  /** Server-side cryptographic verification of Razorpay Checkout credentials. */
  verify: (payload) => api.post('/subscription/verify', payload),
  /** Cancel automatic renewal while preserving access until period end. */
  cancel: () => api.post('/subscription/cancel'),
};
