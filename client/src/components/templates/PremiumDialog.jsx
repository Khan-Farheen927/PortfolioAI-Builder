import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import Modal from '../ui/Modal.jsx';
import DemoCheckoutModal from '../billing/DemoCheckoutModal.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { ApiError } from '../../services/api.js';
import usePricing from '../../hooks/usePricing.js';
import { PREMIUM_TEMPLATE_COUNT, FREE_TEMPLATE_COUNT, TEMPLATE_COUNT } from '../../data/templateCatalogue.js';

/**
 * Shared Premium Upgrade Modal.
 *
 * Used across locked Premium templates, AI Project Builder, multiple-portfolio
 * creation, advanced customization, and advanced AI analyzer locks.
 *
 * Supports transparent plan selection (`intro` ₹9 / 10 days with explicit
 * renewal disclosure & consent, `monthly` ₹299/mo, and `yearly`), Razorpay
 * Checkout.js + HMAC server verification, and graceful error/cancellation handling.
 */
export default function PremiumDialog({
  template,
  featureTitle,
  featureDescription,
  open,
  onClose,
  onBrowseFree,
}) {
  const { user, subscription, refreshSubscription, subscriptionLoading, isPremium, upgrade } = useAuth();
  const toast = useToast();
  const { pricing, billing: catalogueBilling } = usePricing();

  const introEligible = subscription?.introEligible !== false && !subscription?.introUsed;
  const [selectedInterval, setSelectedInterval] = useState('monthly');
  const [introConsent, setIntroConsent] = useState(false);
  const [checking, setChecking] = useState(false);
  const [upgrading, setUpgrading] = useState(false);
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [configMessage, setConfigMessage] = useState('');

  useEffect(() => {
    if (!open) {
      setConfigMessage('');
      setIntroConsent(false);
    } else if (introEligible) {
      setSelectedInterval('intro');
    } else {
      setSelectedInterval('monthly');
    }
  }, [open, introEligible]);

  useEffect(() => {
    if (open && isPremium) {
      toast.success('Premium is active on your account.');
      onClose?.();
    }
  }, [open, isPremium, onClose, toast]);

  const checkStatus = async () => {
    setChecking(true);
    const next = await refreshSubscription();
    setChecking(false);
    if (next?.isPremium) {
      toast.success('Premium confirmed. All features and templates are unlocked.');
    } else {
      toast.info('This account is currently on the Free plan.', {
        description: 'Premium activates server-side immediately after payment verification.',
      });
    }
  };

  const billing = catalogueBilling || subscription?.billing || {};
  const razorpayReady = Boolean(billing.razorpayConfigured);
  const razorpaySubReady = Boolean(billing.razorpaySubscriptionConfigured);
  const checkoutReady = billing.upgradePath === 'checkout';
  const devReady = billing.upgradePath === 'development';
  const busy = checking || subscriptionLoading || upgrading;

  const runUpgradeTransaction = async (intervalToUse, options = {}) => {
    setConfigMessage('');
    setUpgrading(true);
    try {
      const result = await upgrade(intervalToUse, options);

      if (result.mode === 'cancelled') {
        toast.info('Checkout closed — your account was not charged.');
        return;
      }

      if (result.mode === 'checkout') {
        toast.info('Opening secure checkout…', {
          description: 'Premium activates once the payment provider confirms your payment.',
        });
        window.location.assign(result.url);
        return;
      }

      setDemoModalOpen(false);
      if (result.simulated || result.activation === 'development') {
        toast.success(
          `Simulated Demo Payment (${result.displayAmount || ''} ${result.currency || 'INR'}) — Premium Active!`,
          {
            description: 'Recorded as a simulated transaction (no real money charged).',
          }
        );
      } else {
        toast.success('Premium is now active — every template and AI tool is unlocked!');
      }
    } catch (error) {
      if (error instanceof ApiError && (error.code === 'BILLING_NOT_CONFIGURED' || error.status === 503)) {
        setConfigMessage(error.message);
      } else {
        toast.error(error.message || 'Could not complete checkout.');
        if (options.simulateFailure) {
          throw error;
        }
      }
    } finally {
      setUpgrading(false);
    }
  };

  const startUpgrade = async () => {
    setConfigMessage('');
    if (devReady && !razorpayReady) {
      setDemoModalOpen(true);
      return;
    }
    if (selectedInterval === 'intro' && !introConsent) {
      toast.error('Please accept the introductory offer terms before continuing.');
      return;
    }
    await runUpgradeTransaction(selectedInterval, {
      consentAccepted: selectedInterval === 'intro' ? introConsent : true,
    });
  };

  const modalTitle = template
    ? `Unlock "${template.name}"`
    : featureTitle || 'Upgrade to PortiAI Premium';

  const modalDescription = template
    ? `Part of the ${PREMIUM_TEMPLATE_COUNT} Premium portfolio designs.`
    : featureDescription || 'Unlock all 106 templates, unlimited portfolios, AI Project Builder, and Advanced AI Insights.';

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title={modalTitle}
      description={modalDescription}
      footer={
        <>
          <button type="button" onClick={onClose} className="btn-secondary">
            Maybe later
          </button>
          <Link to="/premium" className="btn-secondary" onClick={onClose}>
            Full pricing
          </Link>
          {user ? (
            <button
              type="button"
              onClick={startUpgrade}
              disabled={busy || (selectedInterval === 'intro' && !introConsent)}
              className="btn-primary"
            >
              {upgrading ? (
                <Loader2 size={14} className="animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles size={14} aria-hidden="true" />
              )}
              {upgrading
                ? 'Processing…'
                : selectedInterval === 'intro' && pricing?.intro
                  ? `Start ${pricing.intro.days}-Day Access (${pricing.intro.display})`
                  : selectedInterval === 'yearly' && pricing?.yearly
                    ? `Upgrade Yearly (${pricing.yearly.display})`
                    : pricing?.monthly
                      ? `Upgrade Monthly (${pricing.monthly.display})`
                      : 'Upgrade to Premium'}
            </button>
          ) : (
            <Link to="/signup" className="btn-primary" onClick={onClose}>
              Create free account
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          )}
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-lg border border-line bg-canvasAlt p-3.5">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-hover">
            <Lock size={15} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[13px] font-medium text-ink">
              {user ? `${user.name} · ${subscription?.label || 'Free'} Plan` : 'Browsing as guest'}
            </p>
            <p className="mt-0.5 text-[12.5px] leading-5 text-muted">
              {user
                ? `Free accounts include 1 portfolio, ${FREE_TEMPLATE_COUNT} Free templates, PDF export, and basic AI assistance.`
                : `Create a free account to build your first portfolio with ${FREE_TEMPLATE_COUNT} Free templates, or unlock all ${TEMPLATE_COUNT} with Premium.`}
            </p>
          </div>
        </div>

        {/* Plan Selector */}
        {pricing ? (
          <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Select billing plan">
            {introEligible && pricing.intro ? (
              <button
                type="button"
                role="radio"
                aria-checked={selectedInterval === 'intro'}
                onClick={() => setSelectedInterval('intro')}
                className={`rounded-lg border p-3 text-left transition-colors ${
                  selectedInterval === 'intro'
                    ? 'border-accent bg-accent-soft/60'
                    : 'border-line bg-surface hover:border-lineStrong'
                }`}
              >
                <span className="badge-premium mb-1">10-Day Offer</span>
                <p className="mt-1 text-lg font-semibold text-ink tabular-nums">{pricing.intro.display}</p>
                <p className="text-[11px] text-muted">First {pricing.intro.days} days</p>
              </button>
            ) : null}

            <button
              type="button"
              role="radio"
              aria-checked={selectedInterval === 'monthly'}
              onClick={() => setSelectedInterval('monthly')}
              className={`rounded-lg border p-3 text-left transition-colors ${
                selectedInterval === 'monthly'
                  ? 'border-accent bg-accent-soft/60'
                  : 'border-line bg-surface hover:border-lineStrong'
              }`}
            >
              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">Monthly</span>
              <p className="mt-1 text-lg font-semibold text-ink tabular-nums">{pricing.monthly.display}</p>
              <p className="text-[11px] text-muted">per month</p>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={selectedInterval === 'yearly'}
              onClick={() => setSelectedInterval('yearly')}
              className={`rounded-lg border p-3 text-left transition-colors ${
                selectedInterval === 'yearly'
                  ? 'border-accent bg-accent-soft/60'
                  : 'border-line bg-surface hover:border-lineStrong'
              }`}
            >
              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-accent">
                {pricing.yearly.savingPercent > 0 ? `Save ${pricing.yearly.savingPercent}%` : 'Annual'}
              </span>
              <p className="mt-1 text-lg font-semibold text-ink tabular-nums">{pricing.yearly.display}</p>
              <p className="text-[11px] text-muted">per year</p>
            </button>
          </div>
        ) : null}

        {/* Transparent Disclosure & Explicit Consent for ₹9 Introductory Offer */}
        {selectedInterval === 'intro' && pricing?.intro ? (
          <div className="rounded-lg border border-accent-line bg-accent-soft/40 p-3.5 text-[12px] leading-5">
            <p className="font-semibold text-ink">Transparent Introductory Terms</p>
            <p className="mt-1 text-inkSoft">
              {razorpaySubReady
                ? `Pay ${pricing.intro.display} today for ${pricing.intro.days} days of full Premium access. After ${pricing.intro.days} days, your subscription renews automatically at ${pricing.monthly.display}/month unless cancelled beforehand in Subscription Settings.`
                : `Pay ${pricing.intro.display} today for ${pricing.intro.days} days of full Premium access. Automatic recurring billing is not enabled on this deployment, so there are zero automatic charges after ${pricing.intro.days} days (${pricing.monthly.display}/month only if you choose to renew manually).`}
            </p>
            <label className="mt-2.5 flex cursor-pointer items-start gap-2 text-ink">
              <input
                type="checkbox"
                checked={introConsent}
                onChange={(e) => setIntroConsent(e.target.checked)}
                className="checkbox mt-0.5"
              />
              <span>
                I understand the {pricing.intro.days}-day introductory offer terms
                {razorpaySubReady
                  ? ` and authorize recurring renewal at ${pricing.monthly.display}/month after ${pricing.intro.days} days unless I cancel.`
                  : ' and confirm this 10-day pass.'}
              </span>
            </label>
          </div>
        ) : null}

        <ul className="space-y-1.5">
          {[
            `All ${TEMPLATE_COUNT} templates (${PREMIUM_TEMPLATE_COUNT} Premium + ${FREE_TEMPLATE_COUNT} Free)`,
            'Unlimited portfolios, duplicating, and advanced layout controls',
            'AI Project Builder — generate specs, features & add directly to portfolios',
            'Advanced AI-enriched Portfolio Analyzer + selectable-text PDF export',
          ].map((item) => (
            <li key={item} className="flex items-start gap-2 text-[12.5px] leading-5 text-inkSoft">
              <Check size={14} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
              {item}
            </li>
          ))}
        </ul>

        <div className="rounded-lg border border-line bg-surface p-3">
          <p className="flex items-center gap-1.5 text-[12px] font-medium text-ink">
            <ShieldCheck size={14} className="text-accent" aria-hidden="true" />
            Server-verified entitlement
          </p>
          <p className="mt-1 text-[11.5px] leading-5 text-muted">
            {razorpayReady
              ? 'Payments are processed via Razorpay Checkout and verified server-side with HMAC-SHA256 before Premium activates.'
              : checkoutReady
                ? 'Opens your configured payment provider; Premium activates only after signed webhook confirmation.'
                : devReady
                  ? 'Simulated Demo Payment Mode is active on this server (no real money charged; backend plan prices are verified and stored as simulated transactions).'
                  : 'Razorpay credentials are not yet configured on this server — set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in server/.env.'}
          </p>
          {configMessage ? (
            <div
              className="mt-2.5 flex items-start gap-2 rounded-md border border-warningLine bg-warningSoft p-2.5 text-[11.5px] leading-5 text-warning"
              role="alert"
            >
              <AlertTriangle size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
              <p>{configMessage}</p>
            </div>
          ) : null}

          {user ? (
            <button
              type="button"
              onClick={checkStatus}
              className="btn-secondary btn-sm mt-2.5"
              disabled={busy}
            >
              <RefreshCw size={12} className={busy ? 'animate-spin' : ''} aria-hidden="true" />
              {busy ? 'Checking…' : 'Refresh subscription status'}
            </button>
          ) : null}
        </div>

        {onBrowseFree ? (
          <button
            type="button"
            onClick={onBrowseFree}
            className="text-[12.5px] font-medium text-accent-hover hover:underline hover:underline-offset-4"
          >
            Browse the 6 Free templates instead
          </button>
        ) : null}
      </div>

      <DemoCheckoutModal
        open={demoModalOpen}
        onClose={() => setDemoModalOpen(false)}
        initialInterval={selectedInterval}
        pricing={pricing}
        introEligible={introEligible}
        busy={upgrading}
        onConfirmDemoPayment={(intervalToUse, options) => runUpgradeTransaction(intervalToUse, options)}
      />
    </Modal>
  );
}
