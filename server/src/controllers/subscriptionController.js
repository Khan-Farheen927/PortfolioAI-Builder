import crypto from 'node:crypto';
import { z } from 'zod';
import { User } from '../models/User.js';
import { Payment, WebhookEvent } from '../models/Payment.js';
import { Portfolio } from '../models/Portfolio.js';
import {
  env,
  isCheckoutConfigured,
  isDevUpgradeEnabled,
  isRazorpayConfigured,
  isRazorpaySubscriptionConfigured,
  checkoutUrlFor,
} from '../config/env.js';
import { getPricing, priceForInterval } from '../config/pricing.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  activatePremium,
  markSubscriptionCancelled,
  resolveEntitlements,
  resolveUpgradePath,
  isPremiumUser,
} from '../services/subscriptionService.js';
import {
  createRazorpayOrder,
  createRazorpayIntroSubscription,
  cancelRazorpaySubscriptionRemote,
  fetchRazorpayPayment,
  verifyRazorpayOrderSignature,
  verifyRazorpaySubscriptionSignature,
  verifyRazorpayWebhookSignature,
} from '../services/razorpayService.js';
import { PREMIUM_TEMPLATE_IDS, FREE_TEMPLATE_IDS, TEMPLATE_IDS } from '../utils/portfolioDefaults.js';

/**
 * Plan definitions served to the Pricing page, Upgrade modal, and Dashboard.
 *
 * `plans` keeps the 2-card (`free` + `premium`) structure for existing callers,
 * while `tiers` exposes all 4 transparent checkout options (`free`, `intro`,
 * `monthly`, `yearly`). Every price comes from `config/pricing.js`.
 */
const buildTiers = () => {
  const pricing = getPricing();
  const premiumTemplateCount = PREMIUM_TEMPLATE_IDS.length;
  const freeTemplateCount = FREE_TEMPLATE_IDS.length;
  const introAutoRenewSupported = isRazorpaySubscriptionConfigured();

  return [
    {
      id: 'free',
      name: 'Free',
      badge: 'Starter',
      amount: 0,
      currency: pricing.currency,
      price: '₹0',
      cadence: 'forever',
      interval: null,
      description: 'Create, preview, publish, and export your first professional portfolio.',
      features: [
        '1 complete portfolio with live preview',
        `${freeTemplateCount} foundational templates`,
        'Basic AI writing assistant & chat builder',
        'Basic 100-point rule-based portfolio analyzer',
        'Public shareable portfolio URL (/p/slug)',
        'Selectable-text A4 PDF download',
      ],
      limits: [
        '100+ Premium templates locked',
        'Single portfolio limit',
        'AI Project Builder & Advanced AI Analyzer locked',
      ],
    },
    {
      id: 'intro',
      name: 'Introductory Access',
      badge: '10-Day Trial Offer',
      amount: pricing.intro.amount,
      currency: pricing.currency,
      price: pricing.intro.display,
      cadence: `for first ${pricing.intro.days} days`,
      interval: 'intro',
      popular: false,
      autoRenewSupported: introAutoRenewSupported,
      recurringAmount: pricing.monthly.amount,
      recurringDisplay: pricing.monthly.display,
      disclosure: introAutoRenewSupported
        ? `${pricing.intro.display} today for ${pricing.intro.days} days of full Premium access. Renews automatically at ${pricing.monthly.display}/month after ${pricing.intro.days} days unless cancelled before renewal.`
        : `${pricing.intro.display} one-time pass for ${pricing.intro.days} days of full Premium access. Does not auto-renew (${pricing.monthly.display}/month thereafter only if you choose to renew manually).`,
      description: `Experience every Premium template and AI tool for ${pricing.intro.days} days.`,
      features: [
        `All ${TEMPLATE_IDS.length} templates (${premiumTemplateCount} Premium + ${freeTemplateCount} Free)`,
        'Unlimited portfolios & duplicating',
        'AI Project Builder with portfolio export',
        'Advanced AI-enriched Portfolio Analyzer',
        'Advanced layout density & section ordering',
        'Cancel anytime from Subscription Settings',
      ],
      limits: ['One-time introductory offer per account'],
    },
    {
      id: 'monthly',
      name: 'Monthly Premium',
      badge: 'Most Popular',
      amount: pricing.monthly.amount,
      currency: pricing.currency,
      price: pricing.monthly.display,
      cadence: pricing.monthly.cadenceLabel,
      interval: 'monthly',
      popular: true,
      description: 'Full creative control for active job seekers, freelancers, and builders.',
      features: [
        `All ${TEMPLATE_IDS.length} templates (${premiumTemplateCount} Premium designs)`,
        'Create & manage multiple tailored portfolios',
        'AI Project Builder (specs, features, docs & portfolio sync)',
        'Advanced AI generation & executive tones',
        'Advanced AI + rubric Portfolio Analyzer',
        'Compact density & custom section ordering',
      ],
      limits: [],
    },
    {
      id: 'yearly',
      name: 'Yearly Premium',
      badge: pricing.yearly.savingPercent > 0 ? `Save ${pricing.yearly.savingPercent}%` : 'Annual Value',
      amount: pricing.yearly.amount,
      currency: pricing.currency,
      price: pricing.yearly.display,
      cadence: pricing.yearly.cadenceLabel,
      effectiveMonthlyDisplay: pricing.yearly.effectiveMonthlyDisplay,
      saving: pricing.yearly.saving,
      savingPercent: pricing.yearly.savingPercent,
      interval: 'yearly',
      popular: false,
      description: 'Year-round career presence, unlimited portfolios, and maximum savings.',
      features: [
        `Everything in Monthly Premium (${pricing.yearly.effectiveMonthlyDisplay}/mo effective)`,
        `All ${TEMPLATE_IDS.length} Free & Premium templates`,
        'Unlimited portfolios, AI Project Builder & PDF exports',
        'Priority daily AI request allowance',
        pricing.yearly.savingAmount > 0
          ? `Save ${pricing.yearly.saving} compared to 12 monthly payments`
          : '12 full months of uninterrupted Premium access',
      ],
      limits: [],
    },
  ];
};

const buildPlans = () => {
  const pricing = getPricing();
  const premiumTemplateCount = PREMIUM_TEMPLATE_IDS.length;
  const freeTemplateCount = FREE_TEMPLATE_IDS.length;

  return [
    {
      id: 'free',
      name: 'Free',
      amount: 0,
      currency: pricing.currency,
      price: 'Free',
      cadence: 'forever',
      interval: null,
      description: 'Everything you need to build, publish, and download your first portfolio.',
      features: [
        `1 portfolio + all ${freeTemplateCount} Free templates`,
        'Live preview, publishing & public link',
        'Basic AI writing assistant & rule-based analyzer',
        'Multi-page selectable-text PDF download',
      ],
      limits: ['Premium template catalogue, multiple portfolios & AI Project Builder require Premium'],
    },
    {
      id: 'premium',
      name: 'Premium',
      amount: pricing.monthly.amount,
      currency: pricing.currency,
      price: pricing.monthly.display,
      cadence: pricing.monthly.cadenceLabel,
      interval: 'monthly',
      description: `Unlock all ${TEMPLATE_IDS.length} designs, unlimited portfolios, AI Project Builder, and advanced AI insights.`,
      features: [
        `All ${premiumTemplateCount} premium templates (${TEMPLATE_IDS.length} total designs)`,
        'Multiple portfolios & advanced layout customization',
        'AI Project Builder with direct portfolio integration',
        'Advanced AI-enriched Portfolio Analyzer & higher AI caps',
      ],
      limits: [],
      pricing: {
        intro: {
          amount: pricing.intro.amount,
          display: pricing.intro.display,
          days: pricing.intro.days,
          cadence: pricing.intro.cadenceLabel,
          recurringDisplay: pricing.monthly.display,
        },
        monthly: {
          amount: pricing.monthly.amount,
          display: pricing.monthly.display,
          cadence: pricing.monthly.cadenceLabel,
        },
        yearly: {
          amount: pricing.yearly.amount,
          display: pricing.yearly.display,
          cadence: pricing.yearly.cadenceLabel,
          saving: pricing.yearly.saving,
          savingPercent: pricing.yearly.savingPercent,
        },
        confirmed: pricing.confirmed,
        note: pricing.note,
      },
    },
  ];
};

const buildCatalogueConfig = () => {
  const pricing = getPricing();
  const razorpayReady = isRazorpayConfigured();
  return {
    plans: buildPlans(),
    tiers: buildTiers(),
    pricing,
    billing: {
      providerConfigured: Boolean(env.billing.webhookSecret || env.razorpay.webhookSecret || razorpayReady),
      razorpayConfigured: razorpayReady,
      razorpaySubscriptionConfigured: isRazorpaySubscriptionConfigured(),
      razorpayKeyId: razorpayReady ? env.razorpay.keyId : null,
      checkoutConfigured: isCheckoutConfigured(),
      devUpgradeEnabled: isDevUpgradeEnabled(),
      upgradePath: resolveUpgradePath(),
    },
  };
};

/** GET /api/subscription/plans — public pricing, no session required. */
export const getPlans = asyncHandler(async (_req, res) => {
  res.json({ success: true, data: buildCatalogueConfig() });
});

/** GET /api/subscription — authenticated entitlement, counts, and recent payment history. */
export const getSubscription = asyncHandler(async (req, res) => {
  const [payments, portfolioCount] = await Promise.all([
    Payment.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(15),
    Portfolio.countDocuments({ userId: req.user._id }),
  ]);

  res.json({
    success: true,
    data: {
      subscription: resolveEntitlements(req.user),
      usage: {
        portfolios: portfolioCount,
      },
      payments: payments.map((p) => p.toOwnerJSON()),
      ...buildCatalogueConfig(),
    },
  });
});

/** GET /api/subscription/payments — full payment & billing ledger for the signed-in user. */
export const getPaymentHistory = asyncHandler(async (req, res) => {
  const payments = await Payment.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(50);
  res.json({
    success: true,
    data: {
      payments: payments.map((p) => p.toOwnerJSON()),
    },
  });
});

// Strictly strips any client-supplied amount/price/currency fields so the
// backend pricing table (`config/pricing.js`) remains the sole source of truth.
const checkoutSchema = z
  .object({
    interval: z.enum(['intro', 'monthly', 'yearly']).default('monthly'),
    consentAccepted: z.boolean().optional(),
    autoRenew: z.boolean().optional(),
    forceExtend: z.boolean().optional(),
    simulateFailure: z.boolean().optional(),
  })
  .strip();

/**
 * POST /api/subscription/checkout — creates a genuine Razorpay Order/Subscription,
 * redirects to a configured external checkout URL, or runs dev activation in
 * non-production environments when no gateway is configured.
 */
export const startCheckout = asyncHandler(async (req, res) => {
  const { interval, consentAccepted, autoRenew, forceExtend, simulateFailure } = checkoutSchema.parse(
    req.body || {}
  );
  const pricing = getPricing();
  const planPrice = priceForInterval(interval);

  if (interval === 'intro' && req.user.introUsed) {
    throw ApiError.conflict(
      `The ${pricing.intro.display} introductory offer has already been redeemed on this account. Choose Monthly (${pricing.monthly.display}/month) or Yearly (${pricing.yearly.display}/year) Premium.`
    );
  }

  if (interval === 'intro' && consentAccepted !== true) {
    throw new ApiError(
      400,
      'INTRO_CONSENT_REQUIRED',
      `Please review and accept the ${pricing.intro.display} introductory offer terms before proceeding to payment.`
    );
  }

  // Prevent accidental duplicate payment when an auto-renewing subscription is already active.
  if (
    isPremiumUser(req.user) &&
    req.user.autoRenew &&
    !req.user.cancelAtPeriodEnd &&
    !forceExtend &&
    isRazorpayConfigured()
  ) {
    throw new ApiError(
      409,
      'DUPLICATE_SUBSCRIPTION',
      'You already have an active recurring Premium subscription. Manage or cancel it in Subscription Settings before starting another plan.'
    );
  }

  // 1. Genuine Razorpay Checkout (Order or Recurring Subscription)
  if (isRazorpayConfigured()) {

    const receipt = `portiai_${interval}_${req.user._id.toString().slice(-6)}_${Date.now()}`;
    const notes = {
      userId: req.user._id.toString(),
      email: req.user.email,
      interval,
    };

    const useSubscriptionMandate =
      interval === 'intro' && isRazorpaySubscriptionConfigured() && autoRenew !== false;

    if (useSubscriptionMandate) {
      const sub = await createRazorpayIntroSubscription({
        introAmountPaise: planPrice.amountPaise,
        introDays: pricing.intro.days,
        currency: pricing.currency,
        notes,
      });

      const renewalDate = new Date(Date.now() + pricing.intro.days * 24 * 60 * 60 * 1000);
      const payment = await Payment.create({
        userId: req.user._id,
        provider: 'razorpay',
        mode: 'subscription',
        interval: 'intro',
        amount: planPrice.amount,
        amountPaise: planPrice.amountPaise,
        currency: pricing.currency,
        status: 'created',
        receipt,
        razorpaySubscriptionId: sub.id,
        autoRenew: true,
        consentAccepted: true,
        consentTimestamp: new Date(),
        recurringAmount: pricing.monthly.amount,
        description: `PortiAI Introductory Offer (${pricing.intro.days} days @ ${pricing.intro.display}, then ${pricing.monthly.display}/mo)`,
      });

      return res.json({
        success: true,
        data: {
          mode: 'razorpay',
          razorpayMode: 'subscription',
          keyId: env.razorpay.keyId,
          subscriptionId: sub.id,
          paymentRecordId: payment._id.toString(),
          interval,
          amount: planPrice.amount,
          amountPaise: planPrice.amountPaise,
          currency: pricing.currency,
          autoRenew: true,
          recurringAmount: pricing.monthly.amount,
          recurringDisplay: pricing.monthly.display,
          estimatedRenewalDate: renewalDate.toISOString(),
          prefill: {
            name: req.user.name,
            email: req.user.email,
          },
          activation: 'verify_or_webhook',
        },
      });
    }

    // Standard Razorpay Order (Monthly, Yearly, or Fixed-Term 10-Day Intro Pass)
    const order = await createRazorpayOrder({
      amountPaise: planPrice.amountPaise,
      currency: pricing.currency,
      receipt,
      notes,
    });

    const description =
      interval === 'intro'
        ? `PortiAI ${pricing.intro.days}-Day Introductory Access (one-time pass, no auto-renewal)`
        : interval === 'yearly'
          ? 'PortiAI Yearly Premium Membership (12 months)'
          : 'PortiAI Monthly Premium Membership (1 month)';

    const payment = await Payment.create({
      userId: req.user._id,
      provider: 'razorpay',
      mode: 'order',
      interval,
      amount: planPrice.amount,
      amountPaise: planPrice.amountPaise,
      currency: pricing.currency,
      status: 'created',
      receipt,
      razorpayOrderId: order.id,
      autoRenew: false,
      consentAccepted: Boolean(consentAccepted),
      consentTimestamp: consentAccepted ? new Date() : null,
      recurringAmount: null,
      description,
    });

    return res.json({
      success: true,
      data: {
        mode: 'razorpay',
        razorpayMode: 'order',
        keyId: env.razorpay.keyId,
        orderId: order.id,
        paymentRecordId: payment._id.toString(),
        interval,
        amount: planPrice.amount,
        amountPaise: planPrice.amountPaise,
        currency: pricing.currency,
        autoRenew: false,
        recurringAmount: null,
        prefill: {
          name: req.user.name,
          email: req.user.email,
        },
        activation: 'verify_or_webhook',
      },
    });
  }

  // 2. Hosted external checkout URL fallback
  if (Boolean(env.billing.checkoutUrlMonthly || env.billing.checkoutUrlYearly)) {
    const mappedInterval = interval === 'yearly' ? 'yearly' : 'monthly';
    const url = checkoutUrlFor(mappedInterval);
    if (!url) {
      throw ApiError.serviceUnavailable(
        `Checkout for the ${interval} plan is not configured. Set RAZORPAY_KEY_ID/RAZORPAY_KEY_SECRET or BILLING_CHECKOUT_URL_${mappedInterval.toUpperCase()} on the server.`,
        'BILLING_NOT_CONFIGURED'
      );
    }
    return res.json({
      success: true,
      data: {
        mode: 'checkout',
        interval: mappedInterval,
        amount: priceForInterval(mappedInterval).amount,
        currency: pricing.currency,
        url,
        activation: 'webhook',
      },
    });
  }

  // 3. Simulated Demo Payment Mode (non-production only — completely separate from Razorpay)
  if (isDevUpgradeEnabled()) {
    const now = new Date();
    const tierLabel =
      interval === 'intro'
        ? `${pricing.intro.days}-Day Introductory Offer`
        : interval === 'yearly'
          ? 'Yearly Premium'
          : 'Monthly Premium';

    // Never activate Premium if the simulated demo transaction fails.
    if (simulateFailure === true) {
      await Payment.create({
        userId: req.user._id,
        provider: 'dev',
        mode: 'dev',
        interval,
        amount: planPrice.amount,
        amountPaise: planPrice.amountPaise,
        currency: pricing.currency,
        status: 'failed',
        receipt: `demo_failed_${interval}_${Date.now()}`,
        razorpaySignatureVerified: false,
        autoRenew: false,
        consentAccepted: Boolean(consentAccepted),
        consentTimestamp: consentAccepted ? now : null,
        failureCode: 'DEMO_PAYMENT_FAILED',
        failureReason:
          'Simulated demo payment failed — no real money was charged and Premium was not activated.',
        description: `Simulated Demo Payment (${tierLabel} · ${planPrice.display} ${pricing.currency}) — Failed`,
      });

      throw new ApiError(
        402,
        'DEMO_PAYMENT_FAILED',
        'Simulated demo payment failed. No charge was made and Premium was not activated.'
      );
    }

    const untilDate = new Date(now);
    if (interval === 'intro') {
      untilDate.setUTCDate(untilDate.getUTCDate() + pricing.intro.days);
    } else {
      untilDate.setUTCMonth(untilDate.getUTCMonth() + (planPrice.months || 1));
    }

    // Record the simulated demo payment with the authoritative backend plan price FIRST,
    // and activate Premium ONLY after the demo payment transaction succeeds.
    const payment = await Payment.create({
      userId: req.user._id,
      provider: 'dev',
      mode: 'dev',
      interval,
      amount: planPrice.amount,
      amountPaise: planPrice.amountPaise,
      currency: pricing.currency,
      status: 'verified',
      receipt: `demo_${interval}_${Date.now()}`,
      razorpaySignatureVerified: false,
      autoRenew: false,
      consentAccepted: Boolean(consentAccepted),
      consentTimestamp: consentAccepted ? now : null,
      periodStart: now,
      periodEnd: untilDate,
      description: `Simulated Demo Payment — PortiAI ${tierLabel} (${planPrice.display} ${pricing.currency}, no real money charged)`,
    });

    const subscription = await activatePremium(req.user, {
      interval,
      days: interval === 'intro' ? pricing.intro.days : null,
      months: interval === 'intro' ? null : planPrice.months,
      source: 'dev',
      autoRenew: false,
      subscriptionStatus: interval === 'intro' ? 'trialing' : 'active',
    });

    if (req.user.premiumUntil && (!payment.periodEnd || payment.periodEnd.getTime() !== req.user.premiumUntil.getTime())) {
      payment.periodEnd = req.user.premiumUntil;
      await payment.save();
    }

    return res.json({
      success: true,
      data: {
        mode: 'activated',
        interval,
        activation: 'development',
        simulated: true,
        provider: 'dev',
        amount: planPrice.amount,
        amountPaise: planPrice.amountPaise,
        currency: pricing.currency,
        displayAmount: planPrice.display,
        payment: payment.toOwnerJSON(),
        subscription,
        user: req.user.toPublicJSON(),
        message: `Simulated Demo Payment (${planPrice.display} ${pricing.currency}): Premium activated in demo mode. No real money was charged.`,
      },
    });
  }

  throw ApiError.serviceUnavailable(
    'No payment provider is connected to this deployment yet, so Premium cannot be purchased here. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET (or BILLING_CHECKOUT_URL_MONTHLY/YEARLY and BILLING_WEBHOOK_SECRET) to enable checkout.',
    'BILLING_NOT_CONFIGURED'
  );
});

const verifyPaymentSchema = z.object({
  razorpay_order_id: z.string().trim().max(120).optional(),
  razorpay_subscription_id: z.string().trim().max(120).optional(),
  razorpay_payment_id: z.string().trim().min(4).max(120),
  razorpay_signature: z.string().trim().min(16).max(256),
  interval: z.enum(['intro', 'monthly', 'yearly']).optional(),
});

/**
 * POST /api/subscription/verify — cryptographically verifies a Razorpay payment
 * using server-side HMAC-SHA256 before activating Premium.
 */
export const verifyCheckoutPayment = asyncHandler(async (req, res) => {
  if (!isRazorpayConfigured()) {
    throw ApiError.serviceUnavailable(
      'Razorpay is not configured on this server.',
      'BILLING_NOT_CONFIGURED'
    );
  }

  const {
    razorpay_order_id: orderId,
    razorpay_subscription_id: subscriptionId,
    razorpay_payment_id: paymentId,
    razorpay_signature: signature,
    interval: fallbackInterval,
  } = verifyPaymentSchema.parse(req.body || {});

  if (!orderId && !subscriptionId) {
    throw ApiError.badRequest('Either razorpay_order_id or razorpay_subscription_id is required.');
  }

  // Idempotency check: has this exact Razorpay payment already been verified?
  const alreadyVerified = await Payment.findOne({ razorpayPaymentId: paymentId });
  if (alreadyVerified && alreadyVerified.status === 'verified') {
    if (alreadyVerified.userId.toString() !== req.user._id.toString()) {
      throw ApiError.conflict('This payment reference has already been processed.');
    }
    return res.json({
      success: true,
      data: {
        verified: true,
        idempotent: true,
        subscription: resolveEntitlements(req.user),
        payment: alreadyVerified.toOwnerJSON(),
        user: req.user.toPublicJSON(),
      },
    });
  }

  const pendingPayment = orderId
    ? await Payment.findOne({ razorpayOrderId: orderId, userId: req.user._id })
    : await Payment.findOne({ razorpaySubscriptionId: subscriptionId, userId: req.user._id });

  if (!pendingPayment) {
    throw ApiError.notFound('No matching checkout session was found for your account.');
  }

  const signatureValid = orderId
    ? verifyRazorpayOrderSignature({ orderId, paymentId, signature })
    : verifyRazorpaySubscriptionSignature({ subscriptionId, paymentId, signature });

  if (!signatureValid) {
    pendingPayment.status = 'failed';
    pendingPayment.failureCode = 'INVALID_SIGNATURE';
    pendingPayment.failureReason = 'Razorpay HMAC-SHA256 signature verification failed.';
    await pendingPayment.save();
    throw new ApiError(
      400,
      'INVALID_PAYMENT_SIGNATURE',
      'Payment signature verification failed. Premium was not activated.'
    );
  }

  // Verify the payment status & amount directly with Razorpay API when reachable.
  const remotePayment = await fetchRazorpayPayment(paymentId).catch(() => null);
  if (remotePayment && ['failed', 'refunded'].includes(remotePayment.status)) {
    pendingPayment.status = 'failed';
    pendingPayment.failureCode = remotePayment.error_code || 'PAYMENT_NOT_CAPTURED';
    pendingPayment.failureReason = remotePayment.error_description || `Payment status is ${remotePayment.status}.`;
    await pendingPayment.save();
    throw new ApiError(
      400,
      'PAYMENT_FAILED',
      `Payment was not completed (${remotePayment.status}).`
    );
  }
  if (
    orderId &&
    remotePayment &&
    typeof remotePayment.amount === 'number' &&
    remotePayment.amount !== pendingPayment.amountPaise
  ) {
    pendingPayment.status = 'failed';
    pendingPayment.failureCode = 'AMOUNT_MISMATCH';
    pendingPayment.failureReason = 'Captured amount did not match order amount.';
    await pendingPayment.save();
    throw new ApiError(400, 'PAYMENT_AMOUNT_MISMATCH', 'Payment amount mismatch detected.');
  }

  const pricing = getPricing();
  const interval = pendingPayment.interval || fallbackInterval || 'monthly';
  const planPrice = priceForInterval(interval);
  const now = new Date();

  const subscription = await activatePremium(req.user, {
    interval,
    days: interval === 'intro' ? pricing.intro.days : null,
    months: interval === 'intro' ? null : planPrice.months,
    source: 'razorpay',
    autoRenew: Boolean(pendingPayment.autoRenew),
    razorpaySubscriptionId: subscriptionId || null,
    razorpayCustomerId: remotePayment?.customer_id || null,
    subscriptionStatus: interval === 'intro' && pendingPayment.autoRenew ? 'trialing' : 'active',
  });

  pendingPayment.razorpayPaymentId = paymentId;
  pendingPayment.status = 'verified';
  pendingPayment.razorpaySignatureVerified = true;
  pendingPayment.periodStart = now;
  pendingPayment.periodEnd = req.user.premiumUntil;
  await pendingPayment.save();

  res.json({
    success: true,
    data: {
      verified: true,
      idempotent: false,
      subscription,
      payment: pendingPayment.toOwnerJSON(),
      user: req.user.toPublicJSON(),
    },
  });
});

const failedPaymentSchema = z.object({
  razorpay_order_id: z.string().trim().max(120).optional(),
  razorpay_subscription_id: z.string().trim().max(120).optional(),
  razorpay_payment_id: z.string().trim().max(120).optional(),
  reason: z.enum(['cancelled', 'failed']).default('cancelled'),
  code: z.string().trim().max(120).optional(),
  description: z.string().trim().max(400).optional(),
});

/**
 * POST /api/subscription/payment-failed — records user cancellations or gateway
 * errors cleanly without altering current plan entitlements.
 */
export const recordPaymentFailure = asyncHandler(async (req, res) => {
  const {
    razorpay_order_id: orderId,
    razorpay_subscription_id: subscriptionId,
    reason,
    code,
    description,
  } = failedPaymentSchema.parse(req.body || {});

  let payment = null;
  if (orderId) {
    payment = await Payment.findOne({ razorpayOrderId: orderId, userId: req.user._id });
  } else if (subscriptionId) {
    payment = await Payment.findOne({ razorpaySubscriptionId: subscriptionId, userId: req.user._id });
  }

  if (payment && payment.status === 'created') {
    payment.status = reason === 'cancelled' ? 'cancelled' : 'failed';
    payment.failureCode = code || (reason === 'cancelled' ? 'USER_CANCELLED' : 'GATEWAY_FAILURE');
    payment.failureReason =
      description ||
      (reason === 'cancelled'
        ? 'Checkout was closed before completing payment.'
        : 'Payment could not be completed.');
    await payment.save();
  }

  res.json({
    success: true,
    data: {
      recorded: Boolean(payment),
      subscription: resolveEntitlements(req.user),
      payment: payment ? payment.toOwnerJSON() : null,
    },
  });
});

/**
 * POST /api/subscription/cancel — cancels auto-renewal while preserving Premium
 * access through `premiumUntil` and keeping every portfolio & AI project safe.
 */
export const cancelSubscription = asyncHandler(async (req, res) => {
  if (!isPremiumUser(req.user) && req.user.subscriptionStatus !== 'trialing') {
    throw ApiError.badRequest('There is no active Premium subscription to cancel.');
  }

  if (req.user.razorpaySubscriptionId && isRazorpayConfigured()) {
    await cancelRazorpaySubscriptionRemote(req.user.razorpaySubscriptionId, {
      cancelAtCycleEnd: true,
    }).catch(() => null);
  }

  const subscription = await markSubscriptionCancelled(req.user, { immediate: false });
  res.json({
    success: true,
    data: {
      subscription,
      user: req.user.toPublicJSON(),
      message: req.user.premiumUntil
        ? `Auto-renewal has been cancelled. Your Premium features remain active until ${new Date(req.user.premiumUntil).toLocaleDateString('en-IN', { dateStyle: 'medium' })}, and all your portfolios and projects stay saved.`
        : 'Subscription auto-renewal has been cancelled. All your portfolios and projects remain saved.',
    },
  });
});

const legacyWebhookSchema = z.object({
  event: z.string().max(60).optional(),
  email: z.string().trim().toLowerCase().email('A valid customer email is required.'),
  plan: z.enum(['free', 'premium']),
  premiumUntil: z.string().datetime().nullish(),
  interval: z.enum(['intro', 'monthly', 'yearly']).optional(),
  source: z.string().max(40).optional(),
});

const handleRazorpaySignedWebhook = async (req, res) => {
  const signature = String(req.get('x-razorpay-signature') || '');
  const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}), 'utf8');

  if (!verifyRazorpayWebhookSignature({ rawBody, signature })) {
    throw ApiError.unauthorized('Invalid Razorpay webhook signature.');
  }

  const eventPayload = req.body || {};
  const eventType = String(eventPayload.event || 'unknown');
  const eventId =
    String(req.get('x-razorpay-event-id') || '').trim() ||
    crypto.createHash('sha256').update(rawBody).digest('hex');

  // Idempotent event deduplication
  const existingEvent = await WebhookEvent.findOne({ eventId });
  if (existingEvent) {
    return res.json({
      success: true,
      data: { idempotent: true, event: eventType, eventId },
    });
  }

  const paymentEntity = eventPayload?.payload?.payment?.entity || null;
  const subEntity = eventPayload?.payload?.subscription?.entity || null;
  const orderEntity = eventPayload?.payload?.order?.entity || null;
  const notes = {
    ...(orderEntity?.notes || {}),
    ...(subEntity?.notes || {}),
    ...(paymentEntity?.notes || {}),
  };

  let user = null;
  if (notes.userId && /^[a-f0-9]{24}$/i.test(String(notes.userId))) {
    user = await User.findById(notes.userId);
  }
  if (!user && subEntity?.id) {
    user = await User.findOne({ razorpaySubscriptionId: subEntity.id });
  }
  if (!user && (notes.email || paymentEntity?.email)) {
    user = await User.findOne({ email: String(notes.email || paymentEntity.email).toLowerCase() });
  }

  const pricing = getPricing();

  if (user) {
    if (eventType === 'payment.captured' || eventType === 'order.paid') {
      const paymentId = paymentEntity?.id || null;
      const orderId = paymentEntity?.order_id || orderEntity?.id || null;
      const interval = ['intro', 'monthly', 'yearly'].includes(notes.interval)
        ? notes.interval
        : 'monthly';
      const planPrice = priceForInterval(interval);

      const alreadyCredited = paymentId
        ? await Payment.findOne({ razorpayPaymentId: paymentId, status: 'verified' })
        : null;

      if (!alreadyCredited) {
        await activatePremium(user, {
          interval,
          days: interval === 'intro' ? pricing.intro.days : null,
          months: interval === 'intro' ? null : planPrice.months,
          source: 'razorpay',
          autoRenew: Boolean(user.autoRenew),
          subscriptionStatus: 'active',
        });

        let paymentDoc = orderId
          ? await Payment.findOne({ razorpayOrderId: orderId, userId: user._id })
          : null;

        if (!paymentDoc) {
          paymentDoc = new Payment({
            userId: user._id,
            provider: 'webhook',
            mode: 'webhook',
            interval,
            amount: paymentEntity?.amount ? Math.round(paymentEntity.amount / 100) : planPrice.amount,
            amountPaise: paymentEntity?.amount || planPrice.amountPaise,
            currency: paymentEntity?.currency || pricing.currency,
            razorpayOrderId: orderId,
          });
        }

        if (paymentId) paymentDoc.razorpayPaymentId = paymentId;
        paymentDoc.status = 'verified';
        paymentDoc.razorpaySignatureVerified = true;
        paymentDoc.periodStart = new Date();
        paymentDoc.periodEnd = user.premiumUntil;
        paymentDoc.webhookEventIds = [...new Set([...(paymentDoc.webhookEventIds || []), eventId])];
        await paymentDoc.save();
      }
    } else if (eventType === 'subscription.charged' || eventType === 'subscription.activated') {
      const subId = subEntity?.id || null;
      const paymentId = paymentEntity?.id || null;
      const currentEnd = subEntity?.current_end
        ? new Date(subEntity.current_end * 1000)
        : null;

      const alreadyCredited = paymentId
        ? await Payment.findOne({ razorpayPaymentId: paymentId, status: 'verified' })
        : null;

      if (!alreadyCredited) {
        await activatePremium(user, {
          interval: 'monthly',
          months: 1,
          untilDate: currentEnd,
          extendExisting: !currentEnd && eventType === 'subscription.charged',
          source: 'razorpay',
          autoRenew: true,
          razorpaySubscriptionId: subId,
          subscriptionStatus: 'active',
          nextBillingAt: currentEnd,
        });

        if (paymentId) {
          await Payment.updateOne(
            { razorpayPaymentId: paymentId },
            {
              $setOnInsert: {
                userId: user._id,
                provider: 'webhook',
                mode: 'subscription',
                interval: 'monthly',
                amount: paymentEntity?.amount ? Math.round(paymentEntity.amount / 100) : pricing.monthly.amount,
                amountPaise: paymentEntity?.amount || pricing.monthly.amountPaise,
                currency: paymentEntity?.currency || pricing.currency,
                razorpaySubscriptionId: subId,
              },
              $set: {
                status: 'verified',
                razorpaySignatureVerified: true,
                autoRenew: true,
                periodStart: new Date(),
                periodEnd: user.premiumUntil,
              },
              $addToSet: { webhookEventIds: eventId },
            },
            { upsert: true }
          );
        }
      }
    } else if (eventType === 'subscription.cancelled' || eventType === 'subscription.completed') {
      await markSubscriptionCancelled(user, { immediate: false });
    } else if (eventType === 'subscription.halted') {
      user.autoRenew = false;
      user.subscriptionStatus = 'halted';
      await user.save();
    } else if (eventType === 'payment.failed') {
      const orderId = paymentEntity?.order_id || null;
      if (orderId) {
        await Payment.updateOne(
          { razorpayOrderId: orderId, status: 'created' },
          {
            $set: {
              status: 'failed',
              failureCode: paymentEntity?.error_code || 'WEBHOOK_PAYMENT_FAILED',
              failureReason: paymentEntity?.error_description || 'Payment failed at gateway.',
            },
            $addToSet: { webhookEventIds: eventId },
          }
        );
      }
    }
  }

  await WebhookEvent.create({ eventId, eventType, provider: 'razorpay' });

  return res.json({
    success: true,
    data: {
      event: eventType,
      eventId,
      matchedUser: Boolean(user),
      subscription: user ? resolveEntitlements(user) : null,
    },
  });
};

/**
 * POST /api/subscription/webhook — handles signed Razorpay webhooks
 * (`x-razorpay-signature`) as well as generic billing callbacks (`x-billing-secret`).
 * Disabled (501) unless a webhook secret is configured.
 */
export const billingWebhook = asyncHandler(async (req, res) => {
  const hasRazorpaySignature = Boolean(req.get('x-razorpay-signature'));

  if (hasRazorpaySignature && env.razorpay.webhookSecret) {
    return handleRazorpaySignedWebhook(req, res);
  }

  if (!env.razorpay.webhookSecret && !env.billing.webhookSecret) {
    throw ApiError.notImplemented(
      'No billing provider webhook secret is connected to this deployment. Set RAZORPAY_WEBHOOK_SECRET or BILLING_WEBHOOK_SECRET.'
    );
  }

  if (env.razorpay.webhookSecret && !env.billing.webhookSecret) {
    return handleRazorpaySignedWebhook(req, res);
  }

  const provided = String(req.get('x-billing-secret') || '');
  const expected = env.billing.webhookSecret;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw ApiError.unauthorized('Invalid billing webhook signature.');
  }

  const payload = legacyWebhookSchema.parse(req.body || {});
  const user = await User.findOne({ email: payload.email });
  if (!user) throw ApiError.notFound('No PortiAI account uses that email address.');

  const pricing = getPricing();
  if (payload.plan === 'premium') {
    await activatePremium(user, {
      interval: payload.interval || 'monthly',
      days: payload.interval === 'intro' ? pricing.intro.days : null,
      months: payload.interval === 'yearly' ? 12 : 1,
      untilDate: payload.premiumUntil ? new Date(payload.premiumUntil) : null,
      source: 'billing',
    });
  } else {
    user.plan = 'free';
    user.subscriptionPlan = 'free';
    user.subscriptionStatus = 'expired';
    user.premiumUntil = null;
    user.premiumSource = 'none';
    user.autoRenew = false;
    await user.save();
  }

  res.json({
    success: true,
    data: {
      user: user.toPublicJSON(),
      subscription: resolveEntitlements(user),
      event: payload.event || 'manual.plan_change',
    },
  });
});
