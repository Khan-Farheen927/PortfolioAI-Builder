/**
 * Premium pricing — the single source of truth for every price shown anywhere
 * in PortiAI (the Pricing / Premium page, the upgrade modal, Razorpay order
 * creation, and marketing copy).
 *
 * Pricing structure:
 *   1. Free              — ₹0 forever (first portfolio free, 6 free templates, PDF export)
 *   2. Introductory      — ₹9 for the first 10 days (renews at ₹299/month ONLY when
 *                          a Razorpay Subscription mandate is configured and the user
 *                          explicitly consents; otherwise runs as a fixed 10-day pass
 *                          with zero automatic renewal)
 *   3. Monthly Premium   — ₹299 / month (configurable via PREMIUM_PRICE_MONTHLY)
 *   4. Yearly Premium    — Configurable via PREMIUM_PRICE_YEARLY (default ₹2,499 / year)
 *
 * All amounts are read server-side only. The browser cannot override prices.
 */

const FALLBACK_AMOUNTS = {
  intro: 9,
  introDays: 10,
  monthly: 299,
  yearly: 2499,
};

const CURRENCY_SYMBOLS = { INR: '₹', USD: '$', EUR: '€', GBP: '£' };

const readAmount = (name) => {
  const raw = process.env[name];
  if (raw === undefined || String(raw).trim() === '') return null;
  const value = Number(String(raw).trim());
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round(value);
};

const readPositiveInt = (name, fallback) => {
  const parsed = readAmount(name);
  return parsed && parsed > 0 ? parsed : fallback;
};

const readCurrency = () => {
  const raw = String(process.env.PREMIUM_CURRENCY || 'INR').trim().toUpperCase();
  return /^[A-Z]{3}$/.test(raw) ? raw : 'INR';
};

export const formatAmount = (amount, currency = 'INR') => {
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${CURRENCY_SYMBOLS[currency] || ''}${amount}`;
  }
};

/**
 * Product-wide price configuration.
 */
export const getPricing = () => {
  const currency = readCurrency();
  const envIntro = readAmount('PREMIUM_PRICE_INTRO');
  const envMonthly = readAmount('PREMIUM_PRICE_MONTHLY');
  const envYearly = readAmount('PREMIUM_PRICE_YEARLY');

  const introAmount = envIntro ?? FALLBACK_AMOUNTS.intro;
  const introDays = readPositiveInt('PREMIUM_INTRO_DAYS', FALLBACK_AMOUNTS.introDays);
  const monthlyAmount = envMonthly ?? FALLBACK_AMOUNTS.monthly;
  const yearlyAmount = envYearly ?? FALLBACK_AMOUNTS.yearly;

  const source = envMonthly !== null && envYearly !== null ? 'env' : 'default';

  const fullYearAtMonthlyRate = monthlyAmount * 12;
  const saving = Math.max(0, fullYearAtMonthlyRate - yearlyAmount);
  const savingPercent = fullYearAtMonthlyRate > 0 ? Math.round((saving / fullYearAtMonthlyRate) * 100) : 0;
  const effectiveMonthlyOnYearly = Math.round(yearlyAmount / 12);

  const renewalDateExample = new Date(Date.now() + introDays * 24 * 60 * 60 * 1000).toISOString();

  return {
    plan: 'premium',
    name: 'Premium',
    currency,
    currencySymbol: CURRENCY_SYMBOLS[currency] || '₹',
    source,
    confirmed: source === 'env',
    intro: {
      interval: 'intro',
      days: introDays,
      months: 0,
      amount: introAmount,
      amountPaise: introAmount * 100,
      display: formatAmount(introAmount, currency),
      period: `${introDays} days`,
      cadenceLabel: `for the first ${introDays} days`,
      recurringAmount: monthlyAmount,
      recurringDisplay: formatAmount(monthlyAmount, currency),
      recurringCadence: 'per month',
      estimatedRenewalDate: renewalDateExample,
      termsSummary: `${formatAmount(introAmount, currency)} for ${introDays} days of full Premium access. Auto-renews at ${formatAmount(monthlyAmount, currency)}/month after ${introDays} days only when recurring subscription consent is accepted; cancel anytime before renewal from your dashboard.`,
    },
    monthly: {
      interval: 'monthly',
      days: 30,
      months: 1,
      amount: monthlyAmount,
      amountPaise: monthlyAmount * 100,
      display: formatAmount(monthlyAmount, currency),
      period: 'month',
      cadenceLabel: 'per month',
    },
    yearly: {
      interval: 'yearly',
      days: 365,
      months: 12,
      amount: yearlyAmount,
      amountPaise: yearlyAmount * 100,
      display: formatAmount(yearlyAmount, currency),
      effectiveMonthlyDisplay: formatAmount(effectiveMonthlyOnYearly, currency),
      period: 'year',
      cadenceLabel: 'per year',
      fullYearAtMonthlyRate: formatAmount(fullYearAtMonthlyRate, currency),
      saving: formatAmount(saving, currency),
      savingAmount: saving,
      savingPercent,
    },
    note:
      source === 'env'
        ? null
        : 'Default pricing active — set PREMIUM_PRICE_MONTHLY and PREMIUM_PRICE_YEARLY in server/.env to customize.',
  };
};

/** Plan pricing lookup keyed by interval (`intro` | `monthly` | `yearly`). */
export const priceForInterval = (interval) => {
  const pricing = getPricing();
  if (interval === 'intro') return pricing.intro;
  if (interval === 'yearly') return pricing.yearly;
  return pricing.monthly;
};
