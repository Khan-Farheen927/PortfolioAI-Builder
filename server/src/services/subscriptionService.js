import {
  env,
  isCheckoutConfigured,
  isDevUpgradeEnabled,
  isRazorpayConfigured,
  isRazorpaySubscriptionConfigured,
} from '../config/env.js';
import { getPricing, priceForInterval } from '../config/pricing.js';
import { SECTION_IDS, PREMIUM_TEMPLATE_IDS, FREE_TEMPLATE_IDS, TEMPLATE_IDS } from '../utils/portfolioDefaults.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * Centralized Free & Premium Membership Authority.
 *
 * The backend is the sole source of truth for subscription status and feature
 * permissions. Every restricted route re-verifies the user's entitlement here
 * so direct API calls cannot bypass frontend locks.
 *
 * Plan changes happen ONLY through:
 *   1. Cryptographically verified Razorpay payment or subscription callback
 *   2. Signed Razorpay / billing webhook event
 *   3. Non-production development switch (`BILLING_DEV_UPGRADE`)
 *   4. Operator grant script (`server/scripts/grant-premium.mjs`)
 */
export const FREE_PORTFOLIO_LIMIT = 1;
const FREE_PLAN_LABEL = 'Free';
const PREMIUM_PLAN_LABEL = 'Premium';

const isExpired = (until) => Boolean(until && new Date(until).getTime() <= Date.now());

export const resolveUpgradePath = () => {
  if (isRazorpayConfigured()) return 'razorpay';
  if (Boolean(env.billing.checkoutUrlMonthly || env.billing.checkoutUrlYearly)) return 'checkout';
  if (isDevUpgradeEnabled()) return 'development';
  return 'operator';
};

export const resolveEntitlements = (user) => {
  const onPremiumPlan = user?.plan === 'premium';
  const expired = isExpired(user?.premiumUntil);
  const isPremium = onPremiumPlan && !expired;

  const rawSubStatus = user?.subscriptionStatus || 'none';
  let subscriptionStatus = rawSubStatus;
  if (onPremiumPlan && expired) {
    subscriptionStatus = 'expired';
  } else if (isPremium && (rawSubStatus === 'none' || rawSubStatus === 'expired')) {
    subscriptionStatus = user?.cancelAtPeriodEnd ? 'cancelled' : 'active';
  }

  const subscriptionPlan = isPremium
    ? user?.subscriptionPlan && user.subscriptionPlan !== 'free'
      ? user.subscriptionPlan
      : 'monthly'
    : 'free';

  const upgradePath = resolveUpgradePath();
  const razorpayReady = isRazorpayConfigured();
  const pricing = getPricing();
  const activeTierPrice = isPremium ? priceForInterval(subscriptionPlan) : null;
  const isSimulated = Boolean(isPremium && user?.premiumSource === 'dev');

  return {
    plan: isPremium ? 'premium' : 'free',
    isPremium,
    label: isPremium ? PREMIUM_PLAN_LABEL : FREE_PLAN_LABEL,
    premiumSince: user?.premiumSince ? new Date(user.premiumSince).toISOString() : null,
    premiumUntil: user?.premiumUntil ? new Date(user.premiumUntil).toISOString() : null,
    expired: onPremiumPlan && expired,
    source: user?.premiumSource || 'none',
    isSimulated,
    subscriptionPlan,
    subscriptionStatus,
    status: subscriptionStatus,
    planAmount: activeTierPrice ? activeTierPrice.amount : 0,
    planAmountPaise: activeTierPrice ? activeTierPrice.amountPaise : 0,
    planCurrency: pricing.currency,
    planDisplayAmount: activeTierPrice ? activeTierPrice.display : '₹0',
    planCadence: activeTierPrice ? activeTierPrice.cadenceLabel : null,
    autoRenew: isPremium ? Boolean(user?.autoRenew && !user?.cancelAtPeriodEnd) : false,
    cancelAtPeriodEnd: Boolean(user?.cancelAtPeriodEnd),
    cancelledAt: user?.cancelledAt ? new Date(user.cancelledAt).toISOString() : null,
    nextBillingAt:
      isPremium && user?.autoRenew && !user?.cancelAtPeriodEnd && user?.nextBillingAt
        ? new Date(user.nextBillingAt).toISOString()
        : null,
    introUsed: Boolean(user?.introUsed),
    introEligible: !isPremium && !user?.introUsed,
    limits: {
      maxPortfolios: isPremium ? null : FREE_PORTFOLIO_LIMIT,
      freeTemplates: FREE_TEMPLATE_IDS.length,
      totalTemplates: TEMPLATE_IDS.length,
      aiDailyCap: isPremium ? env.gemini.dailyRequestCap : env.gemini.freeDailyRequestCap,
    },
    features: {
      multiplePortfolios: isPremium,
      premiumTemplates: isPremium,
      advancedCustomization: isPremium,
      advancedAiGeneration: isPremium,
      advancedAnalyzer: isPremium,
      aiProjectBuilder: isPremium,
      pdfExport: true,
      publicSharing: true,
      livePreview: true,
    },
    templates: {
      total: TEMPLATE_IDS.length,
      free: FREE_TEMPLATE_IDS.length,
      premium: PREMIUM_TEMPLATE_IDS.length,
      accessible: isPremium ? TEMPLATE_IDS.length : FREE_TEMPLATE_IDS.length,
    },
    billing: {
      providerConfigured: Boolean(env.billing.webhookSecret || env.razorpay.webhookSecret || razorpayReady),
      razorpayConfigured: razorpayReady,
      razorpaySubscriptionConfigured: isRazorpaySubscriptionConfigured(),
      razorpayKeyId: razorpayReady ? env.razorpay.keyId : null,
      checkoutConfigured: isCheckoutConfigured(),
      devUpgradeEnabled: isDevUpgradeEnabled(),
      upgradePath,
      paymentRequired: isCheckoutConfigured(),
    },
  };
};

export const isPremiumUser = (user) => resolveEntitlements(user).isPremium;

/** Throws 403 PREMIUM_REQUIRED when a Free user requests a Premium-only feature. */
export const assertPremiumFeature = (user, featureName = 'Premium feature', customMessage = '') => {
  if (isPremiumUser(user)) return;
  throw ApiError.premiumRequired(
    customMessage ||
      `${featureName} is included with PortiAI Premium. Upgrade your membership to unlock it.`
  );
};

/** Express middleware that gates Premium-only endpoints centrally. */
export const requirePremium = (featureLabel = 'This feature') => (req, _res, next) => {
  try {
    assertPremiumFeature(req.user, featureLabel);
    next();
  } catch (err) {
    next(err);
  }
};

/** Throws a 403 PREMIUM_REQUIRED error when a premium template is requested by a Free user. */
export const assertTemplateAccess = (user, templateId) => {
  if (!templateId) return;
  if (!PREMIUM_TEMPLATE_IDS.includes(templateId)) return;
  if (isPremiumUser(user)) return;
  throw ApiError.premiumRequired(
    'That template is part of PortiAI Premium. Upgrade your account to unlock all 100+ Premium designs, or choose one of the 6 Free templates.'
  );
};

/** Enforces the 1-portfolio limit on Free accounts while preserving existing portfolios. */
export const assertPortfolioSlotAccess = (user, existingPortfolioCount) => {
  if (isPremiumUser(user)) return;
  if (existingPortfolioCount < FREE_PORTFOLIO_LIMIT) return;
  throw ApiError.premiumRequired(
    `Free accounts include ${FREE_PORTFOLIO_LIMIT} portfolio. Upgrade to PortiAI Premium to create, duplicate, and manage multiple portfolios.`
  );
};

/**
 * Enforces basic vs advanced customization on portfolio updates.
 *
 * Free users get full content editing, accent color, font family, and section
 * show/hide toggles. Compact layout density and custom section drag-reordering
 * are Premium customization controls.
 */
export const assertCustomizationAccess = (user, normalizedBody = {}, existingPortfolio = null) => {
  if (isPremiumUser(user)) return;

  if (normalizedBody.theme?.density === 'compact') {
    const wasAlreadyCompact = existingPortfolio?.theme?.density === 'compact';
    if (!wasAlreadyCompact) {
      throw ApiError.premiumRequired(
        'Compact layout density is an advanced customization feature in PortiAI Premium. Upgrade to unlock compact spacing and custom section ordering.'
      );
    }
  }

  if (Array.isArray(normalizedBody.visibleSections)) {
    const incomingIds = normalizedBody.visibleSections.map((s) => s.id);
    const defaultOrderMatch =
      incomingIds.length === SECTION_IDS.length &&
      incomingIds.every((id, idx) => id === SECTION_IDS[idx]);

    if (!defaultOrderMatch) {
      const existingIds = (existingPortfolio?.visibleSections || []).map((s) => s.id);
      const unchangedFromExisting =
        existingIds.length === incomingIds.length &&
        existingIds.every((id, idx) => id === incomingIds[idx]);

      if (!unchangedFromExisting) {
        throw ApiError.premiumRequired(
          'Custom section reordering is part of PortiAI Premium. Free accounts can show or hide sections in the standard order.'
        );
      }
    }
  }
};

/**
 * Applies a verified paid plan to a user document.
 */
export const activatePremium = async (
  user,
  {
    interval = 'monthly',
    days = null,
    months = null,
    source = 'billing',
    autoRenew = false,
    razorpaySubscriptionId = null,
    razorpayCustomerId = null,
    subscriptionStatus = 'active',
    nextBillingAt = null,
    untilDate = null,
    extendExisting = false,
  } = {}
) => {
  const now = new Date();
  const baseDate =
    extendExisting && user.plan === 'premium' && user.premiumUntil && new Date(user.premiumUntil) > now
      ? new Date(user.premiumUntil)
      : new Date(now);

  let until = untilDate ? new Date(untilDate) : new Date(baseDate);
  if (!untilDate) {
    if (typeof days === 'number' && days > 0) {
      until = new Date(baseDate.getTime() + days * 24 * 60 * 60 * 1000);
    } else {
      const m = typeof months === 'number' && months > 0 ? months : interval === 'yearly' ? 12 : 1;
      until.setMonth(until.getMonth() + m);
    }
  }

  user.plan = 'premium';
  user.premiumSince = user.premiumSince || now;
  user.premiumUntil = until;
  user.premiumSource = source;
  user.subscriptionPlan = ['intro', 'monthly', 'yearly'].includes(interval) ? interval : 'monthly';
  user.subscriptionStatus = subscriptionStatus;
  user.autoRenew = Boolean(autoRenew);
  user.cancelAtPeriodEnd = false;
  user.cancelledAt = null;
  user.nextBillingAt = autoRenew ? nextBillingAt || until : null;
  if (razorpaySubscriptionId) user.razorpaySubscriptionId = razorpaySubscriptionId;
  if (razorpayCustomerId) user.razorpayCustomerId = razorpayCustomerId;
  if (interval === 'intro') user.introUsed = true;

  await user.save();
  return resolveEntitlements(user);
};

/**
 * Cancels automatic renewal while preserving paid access until `premiumUntil`
 * and keeping every user portfolio and generated project intact.
 */
export const markSubscriptionCancelled = async (user, { immediate = false } = {}) => {
  const now = new Date();
  user.autoRenew = false;
  user.cancelAtPeriodEnd = !immediate;
  user.cancelledAt = now;
  user.nextBillingAt = null;
  if (immediate || isExpired(user.premiumUntil)) {
    user.plan = 'free';
    user.subscriptionPlan = 'free';
    user.subscriptionStatus = 'expired';
    user.premiumUntil = now;
  } else {
    user.subscriptionStatus = 'cancelled';
  }
  await user.save();
  return resolveEntitlements(user);
};
