import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Crown,
  FlaskConical,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import Modal from '../components/ui/Modal.jsx';
import DemoCheckoutModal from '../components/billing/DemoCheckoutModal.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { ApiError } from '../services/api.js';
import usePricing from '../hooks/usePricing.js';
import {
  TEMPLATE_COUNT,
  PREMIUM_TEMPLATE_COUNT,
  FREE_TEMPLATE_COUNT,
  TEMPLATE_LAYOUTS,
} from '../data/templateCatalogue.js';
import { TEMPLATE_STYLES } from '../data/templateStyles.js';

const COMPARISON = [
  { feature: 'Portfolios you can create', free: '1 portfolio', premium: 'Unlimited portfolios & copies' },
  { feature: 'Template gallery access', free: `${FREE_TEMPLATE_COUNT} Free templates`, premium: `All ${TEMPLATE_COUNT} (${PREMIUM_TEMPLATE_COUNT} Premium)` },
  { feature: 'Structural layouts × visual styles', free: '6 foundational designs', premium: `${TEMPLATE_LAYOUTS.length} layouts × ${TEMPLATE_STYLES.length} styles` },
  { feature: 'AI Portfolio Builder & section assist', free: 'Basic AI generation', premium: 'Advanced AI + executive/storytelling tones' },
  { feature: 'AI Project Builder + Portfolio Sync', free: false, premium: 'Included (specs, features, docs & 1-click sync)' },
  { feature: 'Portfolio Analyzer', free: 'Basic 100-pt rule-based rubric', premium: 'Advanced AI rewrites + readiness diagnostics' },
  { feature: 'Layout customization', free: 'Accent color, font & show/hide', premium: 'Compact density + custom section ordering' },
  { feature: 'Live preview & public /p/slug link', free: true, premium: true },
  { feature: 'Multi-page selectable A4 PDF export', free: true, premium: true },
  { feature: 'Integrated Markdown blog', free: true, premium: true },
];

const FAQ = [
  {
    q: 'How does the ₹9 Introductory Offer work?',
    a: 'Eligible accounts get 10 full days of PortiAI Premium for ₹9. When recurring Razorpay Subscriptions are configured, the plan renews at ₹299/month after day 10 ONLY after you explicitly review and check the consent agreement before paying — and you can cancel auto-renewal anytime in Billing & Settings. When recurring mandates are not configured on the deployment, it operates as a fixed 10-day pass with zero automatic renewal.',
  },
  {
    q: 'How are Razorpay payments verified?',
    a: 'Frontend payment callbacks are never trusted on their own. The backend creates the Razorpay Order or Subscription, verifies the HMAC-SHA256 cryptographic signature using constant-time comparison, cross-checks payment capture status, and stores an idempotent payment ledger entry before unlocking Premium.',
  },
  {
    q: 'What happens if I cancel or let my subscription expire?',
    a: 'When you cancel auto-renewal, your Premium access stays active until the end of your paid period. After expiry, none of your portfolios or generated AI Project Builder specs are deleted — they remain safely in your workspace while Premium-only actions lock cleanly until you renew.',
  },
  {
    q: 'Can Free users still publish and download PDFs?',
    a: 'Yes. Free accounts can create 1 complete portfolio using any of the 6 Free templates, preview across desktop/tablet/mobile, run the 100-point rule-based analyzer, publish to /p/your-slug, and download multi-page selectable-text A4 PDFs.',
  },
];

export default function Premium() {
  const [searchParams] = useSearchParams();
  const { user, subscription, isPremium, refreshSubscription, subscriptionLoading, upgrade } = useAuth();
  const toast = useToast();
  const {
    pricing,
    tiers,
    billing: catalogueBilling,
    loading: pricingLoading,
    error: pricingError,
  } = usePricing();

  const [checking, setChecking] = useState(false);
  const [activeCheckoutPlan, setActiveCheckoutPlan] = useState(null);
  const [introModalOpen, setIntroModalOpen] = useState(false);
  const [introConsentChecked, setIntroConsentChecked] = useState(false);
  const [demoModalState, setDemoModalState] = useState({ open: false, interval: 'monthly' });
  const [configMessage, setConfigMessage] = useState('');

  const billing = catalogueBilling || subscription?.billing || {};
  const razorpayReady = Boolean(billing.razorpayConfigured);
  const razorpaySubReady = Boolean(billing.razorpaySubscriptionConfigured);
  const checkoutReady = billing.upgradePath === 'checkout';
  const devReady = billing.upgradePath === 'development';
  const introEligible = subscription?.introEligible !== false && !subscription?.introUsed;

  useEffect(() => {
    const requested = searchParams.get('plan');
    if (requested === 'intro' && user && !isPremium && introEligible) {
      if (devReady && !razorpayReady) {
        setDemoModalState({ open: true, interval: 'intro' });
      } else {
        setIntroModalOpen(true);
      }
    }
  }, [searchParams, user, isPremium, introEligible, devReady, razorpayReady]);

  const check = async () => {
    setChecking(true);
    const next = await refreshSubscription();
    setChecking(false);
    if (next?.isPremium) {
      toast.success('Premium confirmed — all 106 templates and AI tools are unlocked.');
    } else {
      toast.info('Currently on the Free plan.', {
        description: 'Entitlements are read directly from the server.',
      });
    }
  };

  const executeUpgrade = async (interval, options = {}) => {
    setConfigMessage('');
    setActiveCheckoutPlan(interval);
    try {
      const result = await upgrade(interval, options);
      if (result.mode === 'cancelled') {
        toast.info('Checkout cancelled — your account was not charged.');
        return;
      }
      if (result.mode === 'checkout') {
        toast.info('Redirecting to secure checkout…');
        window.location.assign(result.url);
        return;
      }
      setIntroModalOpen(false);
      setDemoModalState((prev) => ({ ...prev, open: false }));
      if (result.simulated || result.activation === 'development') {
        toast.success(
          `Simulated Demo Payment (${result.displayAmount || ''} ${result.currency || 'INR'}) — Premium Active!`,
          {
            description:
              'Recorded as a simulated payment in Billing & Payment History (no real money charged).',
          }
        );
      } else {
        toast.success('PortiAI Premium is now active!', {
          description: result.subscription?.premiumUntil
            ? `Active through ${new Date(result.subscription.premiumUntil).toLocaleDateString('en-IN', { dateStyle: 'medium' })}.`
            : 'All 106 templates and AI Project Builder are unlocked.',
        });
      }
    } catch (error) {
      if (error instanceof ApiError && (error.code === 'BILLING_NOT_CONFIGURED' || error.status === 503)) {
        setConfigMessage(error.message);
      } else {
        toast.error(error.message || 'Could not complete checkout. Please try again.');
        if (options.simulateFailure) {
          throw error;
        }
      }
    } finally {
      setActiveCheckoutPlan(null);
    }
  };

  const handleSelectPlan = (planId) => {
    if (devReady && !razorpayReady) {
      setDemoModalState({ open: true, interval: planId });
      return;
    }
    if (planId === 'intro') {
      setIntroConsentChecked(false);
      setIntroModalOpen(true);
      return;
    }
    executeUpgrade(planId, { consentAccepted: true });
  };

  const busy = checking || subscriptionLoading || Boolean(activeCheckoutPlan) || pricingLoading;

  const displayTiers = tiers.length
    ? tiers
    : [
        {
          id: 'free',
          name: 'Free',
          badge: 'Starter',
          price: '₹0',
          cadence: 'forever',
          description: 'Create, publish, and export your first portfolio at zero cost.',
          features: [
            '1 complete portfolio with live preview',
            `${FREE_TEMPLATE_COUNT} Free templates`,
            'Basic AI writing assistant',
            'Basic 100-pt rule-based analyzer',
            'Public /p/slug link + A4 PDF download',
          ],
        },
        {
          id: 'intro',
          name: 'Introductory Access',
          badge: '10-Day Trial Offer',
          price: pricing?.intro?.display || '₹9',
          cadence: `for first ${pricing?.intro?.days || 10} days`,
          disclosure: `${pricing?.intro?.display || '₹9'} for ${pricing?.intro?.days || 10} days of full Premium access.`,
          description: 'Test every Premium design and AI tool before committing monthly.',
          features: [
            `All ${TEMPLATE_COUNT} templates`,
            'Unlimited portfolios & duplicating',
            'AI Project Builder + portfolio sync',
            'Advanced AI Portfolio Analyzer',
            'Cancel anytime from Billing Settings',
          ],
        },
        {
          id: 'monthly',
          name: 'Monthly Premium',
          badge: 'Most Popular',
          popular: true,
          price: pricing?.monthly?.display || '₹299',
          cadence: 'per month',
          description: 'Flexible month-to-month access to the entire PortiAI studio.',
          features: [
            `All ${TEMPLATE_COUNT} Free & Premium templates`,
            'Unlimited portfolios & duplicating',
            'AI Project Builder (specs, features & sync)',
            'Advanced AI Analyzer & rewrites',
            'Compact density & section reordering',
          ],
        },
        {
          id: 'yearly',
          name: 'Yearly Premium',
          badge: pricing?.yearly?.savingPercent ? `Save ${pricing.yearly.savingPercent}%` : 'Best Annual Value',
          price: pricing?.yearly?.display || '₹2,499',
          cadence: 'per year',
          saving: pricing?.yearly?.saving,
          effectiveMonthlyDisplay: pricing?.yearly?.effectiveMonthlyDisplay,
          description: 'Full year of uninterrupted Premium access with annual savings.',
          features: [
            'Everything included in Monthly Premium',
            '12 full months of access',
            'Higher daily AI request cap',
            pricing?.yearly?.savingAmount > 0
              ? `Save ${pricing.yearly.saving} vs monthly billing`
              : 'Configurable annual plan',
          ],
        },
      ];

  return (
    <div>
      {/* Header */}
      <section className="border-b border-line ambient-studio-canvas">
        <div className="container-wide py-14 text-center sm:py-16">
          <span className="eyebrow-accent mx-auto">
            <Sparkles size={12} aria-hidden="true" />
            Plans &amp; Pricing
          </span>
          <h1 className="mx-auto mt-4 max-w-3xl text-balance text-[30px] font-semibold leading-[1.1] tracking-[-0.03em] text-ink sm:text-[42px]">
            Start free. Unlock 100+ Premium designs &amp; AI Project Builder when ready.
          </h1>
          <p className="mx-auto mt-3.5 max-w-2xl text-[14.5px] leading-6 text-muted">
            Transparent Indian Rupee (₹) pricing, genuine Razorpay Checkout verification, and zero lock-in — your
            portfolios and generated projects always remain yours.
          </p>

          {/* Live Account Status Pill */}
          <div className="mx-auto mt-7 inline-flex flex-wrap items-center justify-center gap-2 rounded-lg border border-line bg-surface px-4 py-2 text-[12.5px]">
            {user ? (
              isPremium ? (
                <>
                  <ShieldCheck size={14} className="text-success" aria-hidden="true" />
                  <span className="font-semibold text-ink">
                    Premium Active ({subscription?.subscriptionPlan || 'premium'}
                    {subscription?.planDisplayAmount ? ` · ${subscription.planDisplayAmount}` : ''})
                  </span>
                  {(subscription?.isSimulated || subscription?.source === 'dev') ? (
                    <span className="rounded-full border border-warningLine bg-warningSoft px-2 py-0.5 text-[11px] font-semibold text-warning">
                      Simulated Payment
                    </span>
                  ) : null}
                  <span className="text-muted">
                    · {user.email}
                    {subscription?.premiumUntil
                      ? ` · valid until ${new Date(subscription.premiumUntil).toLocaleDateString('en-IN', { dateStyle: 'medium' })}`
                      : ''}
                  </span>
                </>
              ) : (
                <>
                  <Lock size={13} className="text-muted" aria-hidden="true" />
                  <span className="font-medium text-ink">Free Plan</span>
                  <span className="text-muted">
                    · 1 portfolio &amp; {FREE_TEMPLATE_COUNT} Free templates active
                  </span>
                </>
              )
            ) : (
              <>
                <Sparkles size={13} className="text-accent" aria-hidden="true" />
                <span className="text-muted">Sign in or create a free account to start checkout</span>
              </>
            )}

            {user ? (
              <button
                type="button"
                onClick={check}
                disabled={busy}
                className="ml-1 inline-flex items-center gap-1 font-medium text-accent-hover hover:underline"
              >
                <RefreshCw size={11} className={checking ? 'animate-spin' : ''} aria-hidden="true" />
                Refresh
              </button>
            ) : (
              <Link to="/login" className="ml-1 font-medium text-accent-hover hover:underline">
                Sign in
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Gateway / Error Notices */}
      <section className="container-wide pt-8">
        {devReady && !razorpayReady ? (
          <div
            className="mb-6 flex items-start gap-2.5 rounded-lg border border-warningLine bg-warningSoft p-4 text-[13px] text-warning"
            data-testid="demo-billing-banner"
          >
            <FlaskConical size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                Simulated Demo Payment Mode Active (No Real Money Charged)
              </p>
              <p className="mt-0.5 leading-5">
                Checkout runs through PortiAI&apos;s standalone Demo Payment provider (<code className="font-mono">dev</code>) using backend-verified plan prices ({pricing?.intro?.display || '₹9'}, {pricing?.monthly?.display || '₹299'}, {pricing?.yearly?.display || '₹2,499'} {pricing?.currency || 'INR'}). Switch directly to Razorpay Test or Live Mode anytime by setting <code className="font-mono">RAZORPAY_KEY_ID</code> and <code className="font-mono">RAZORPAY_KEY_SECRET</code>.
              </p>
            </div>
          </div>
        ) : null}

        {pricingError ? (
          <div className="mb-6 flex items-start gap-2.5 rounded-lg border border-warningLine bg-warningSoft p-4 text-[13px] text-warning">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <p>Could not load live server pricing ({pricingError.message}). Default amounts are shown below.</p>
          </div>
        ) : null}

        {configMessage ? (
          <div
            className="mb-6 flex items-start gap-2.5 rounded-lg border border-warningLine bg-warningSoft p-4 text-[13px] text-warning"
            role="alert"
          >
            <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">Payment gateway configuration required</p>
              <p className="mt-0.5">{configMessage}</p>
            </div>
          </div>
        ) : null}
      </section>

      {/* 4-Column Pricing Cards */}
      <section className="container-wide pb-14 pt-4">
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
          {displayTiers.map((tier) => {
            const isIntro = tier.id === 'intro';
            const introRedeemed = isIntro && user && !introEligible;
            const isCurrentFree = tier.id === 'free' && user && !isPremium;
            const isCurrentPaid =
              tier.id !== 'free' && isPremium && subscription?.subscriptionPlan === tier.id;
            const thisPlanBusy = activeCheckoutPlan === tier.id;

            return (
              <article
                key={tier.id}
                className={`surface-card flex flex-col justify-between p-6 ${
                  tier.popular ? 'border-accent ring-1 ring-accent/45' : ''
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-[16px] font-semibold text-ink">{tier.name}</h2>
                    <span className={tier.id === 'free' ? 'badge-free' : 'badge-premium'}>
                      {tier.popular ? <Crown size={10} aria-hidden="true" /> : null}
                      {tier.badge}
                    </span>
                  </div>

                  <div className="mt-4 flex items-baseline gap-1.5">
                    <span className="text-[34px] font-semibold tracking-tight text-ink tabular-nums">
                      {tier.price}
                    </span>
                    <span className="text-[12.5px] text-muted">{tier.cadence}</span>
                  </div>

                  {tier.effectiveMonthlyDisplay ? (
                    <p className="mt-1 text-[12px] text-accent">
                      Effective {tier.effectiveMonthlyDisplay}/month
                      {tier.saving ? ` · Save ${tier.saving}` : ''}
                    </p>
                  ) : null}

                  <p className="mt-3 text-[13px] leading-5 text-muted">{tier.description}</p>

                  {isIntro ? (
                    <div className="mt-3 rounded-md border border-accent-line bg-accent-soft/40 p-2.5 text-[11.5px] leading-4 text-inkSoft">
                      {razorpaySubReady
                        ? `${pricing?.intro?.display || '₹9'} for ${pricing?.intro?.days || 10} days, then ${pricing?.monthly?.display || '₹299'}/month unless cancelled before renewal. Explicit consent required at checkout.`
                        : `${pricing?.intro?.display || '₹9'} one-time ${pricing?.intro?.days || 10}-day pass. Does not auto-renew (${pricing?.monthly?.display || '₹299'}/month thereafter only if you renew manually).`}
                    </div>
                  ) : null}

                  <ul className="mt-5 space-y-2 border-t border-line pt-4">
                    {(tier.features || []).map((feat) => (
                      <li key={feat} className="flex items-start gap-2 text-[12.5px] leading-5 text-inkSoft">
                        <Check size={14} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 pt-3">
                  {tier.id === 'free' ? (
                    user ? (
                      <Link to="/dashboard" className="btn-secondary w-full justify-center">
                        {isCurrentFree ? 'Current Plan · Open Dashboard' : 'Included in Workspace'}
                      </Link>
                    ) : (
                      <Link to="/signup" className="btn-secondary w-full justify-center">
                        Start Free
                        <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                    )
                  ) : !user ? (
                    <Link
                      to="/signup"
                      className={`${tier.popular ? 'btn-primary' : 'btn-secondary'} w-full justify-center`}
                    >
                      Sign up for {tier.name}
                      <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  ) : isCurrentPaid ? (
                    <Link to="/dashboard/settings" className="btn-secondary w-full justify-center">
                      Current Plan · Manage Billing
                    </Link>
                  ) : isPremium ? (
                    <Link to="/dashboard/settings" className="btn-secondary w-full justify-center">
                      Active Premium · Manage in Settings
                    </Link>
                  ) : introRedeemed ? (
                    <button type="button" disabled className="btn-secondary w-full justify-center opacity-60">
                      Intro Offer Already Used
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSelectPlan(tier.id)}
                      className={`${tier.popular ? 'btn-primary' : 'btn-secondary'} w-full justify-center`}
                    >
                      {thisPlanBusy ? (
                        <>
                          <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                          Opening Checkout…
                        </>
                      ) : isIntro ? (
                        <>
                          Claim {tier.price} Offer
                          <ArrowRight size={14} aria-hidden="true" />
                        </>
                      ) : (
                        <>
                          Upgrade to {tier.name}
                          <ArrowRight size={14} aria-hidden="true" />
                        </>
                      )}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        {/* Gateway transparency note */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface px-4 py-3 text-[12px] text-muted">
          <div className="flex items-center gap-2">
            <ShieldCheck size={15} className="shrink-0 text-accent" aria-hidden="true" />
            <span>
              {razorpayReady
                ? 'Razorpay Checkout is active — UPI, Cards, Netbanking & Wallets verified via server-side HMAC-SHA256.'
                : checkoutReady
                  ? 'External hosted checkout provider is configured — verified via signed server webhook.'
                  : devReady
                    ? 'Development environment detected — sandbox plan activation is enabled for local testing (disabled in production).'
                    : 'Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in server/.env to accept live or test Razorpay payments.'}
            </span>
          </div>
          {pricing && !pricing.confirmed ? (
            <span className="text-[11.5px] text-faint">
              Configure PREMIUM_PRICE_MONTHLY &amp; PREMIUM_PRICE_YEARLY in server/.env to customize amounts.
            </span>
          ) : null}
        </div>
      </section>

      {/* Feature Comparison Matrix */}
      <section className="border-t border-line bg-canvasAlt/35 py-16">
        <div className="container-wide">
          <div className="max-w-xl">
            <p className="eyebrow text-accent">Plan Comparison</p>
            <h2 className="mt-2 text-[24px] font-semibold tracking-[-0.025em] text-ink sm:text-[30px]">
              Free vs PortiAI Premium
            </h2>
          </div>

          <div className="mt-8 overflow-x-auto rounded-xl border border-line bg-surface">
            <table className="w-full min-w-[600px] border-collapse text-left text-[13.5px]">
              <thead>
                <tr className="border-b border-line bg-canvasAlt/60">
                  <th className="px-5 py-3.5 font-semibold text-ink">Capability</th>
                  <th className="px-5 py-3.5 font-semibold text-muted">Free (₹0)</th>
                  <th className="px-5 py-3.5 font-semibold text-accent-hover">Premium (Intro / Monthly / Yearly)</th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON.map((row) => (
                  <tr key={row.feature} className="border-b border-line last:border-none">
                    <td className="px-5 py-3.5 font-medium text-ink">{row.feature}</td>
                    <td className="px-5 py-3.5 text-muted">
                      {typeof row.free === 'boolean' ? (
                        row.free ? (
                          <Check size={15} className="text-success" aria-label="Included" />
                        ) : (
                          <X size={15} className="text-faint" aria-label="Not included" />
                        )
                      ) : (
                        row.free
                      )}
                    </td>
                    <td className="px-5 py-3.5 font-medium text-inkSoft">
                      {typeof row.premium === 'boolean' ? (
                        row.premium ? (
                          <Check size={15} className="text-accent" aria-label="Included" />
                        ) : (
                          <X size={15} className="text-faint" aria-label="Not included" />
                        )
                      ) : (
                        row.premium
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="border-t border-line py-16">
        <div className="container-wide grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <p className="eyebrow text-accent">Billing &amp; Membership FAQ</p>
            <h2 className="mt-2 text-[24px] font-semibold tracking-[-0.025em] text-ink">
              Straightforward billing rules.
            </h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {FAQ.map((item) => (
              <div key={item.q} className="surface-card p-5">
                <h3 className="text-[14px] font-semibold text-ink">{item.q}</h3>
                <p className="mt-2 text-[13px] leading-6 text-muted">{item.a}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Explicit Consent Modal for ₹9 Introductory Offer */}
      <Modal
        open={introModalOpen}
        onClose={() => setIntroModalOpen(false)}
        size="md"
        title={`Confirm ${pricing?.intro?.display || '₹9'} Introductory Offer`}
        description={`${pricing?.intro?.days || 10} days of full PortiAI Premium access.`}
        footer={
          <>
            <button type="button" onClick={() => setIntroModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button
              type="button"
              disabled={!introConsentChecked || Boolean(activeCheckoutPlan)}
              onClick={() => executeUpgrade('intro', { consentAccepted: true })}
              className="btn-primary"
            >
              {activeCheckoutPlan === 'intro' ? (
                <>
                  <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                  Starting Checkout…
                </>
              ) : (
                <>
                  Proceed to Pay {pricing?.intro?.display || '₹9'}
                  <ArrowRight size={14} aria-hidden="true" />
                </>
              )}
            </button>
          </>
        }
      >
        <div className="space-y-4 text-[13px] leading-6">
          <div className="rounded-lg border border-accent-line bg-accent-soft/40 p-4">
            <p className="font-semibold text-ink">Clear Billing Summary</p>
            <ul className="mt-2 space-y-1.5 text-inkSoft">
              <li>
                • <strong>Due today:</strong> {pricing?.intro?.display || '₹9'} for{' '}
                {pricing?.intro?.days || 10} days of full Premium access.
              </li>
              <li>
                • <strong>Estimated period end:</strong>{' '}
                {new Date(
                  Date.now() + (pricing?.intro?.days || 10) * 24 * 60 * 60 * 1000
                ).toLocaleDateString('en-IN', { dateStyle: 'long' })}
                .
              </li>
              <li>
                • <strong>After {pricing?.intro?.days || 10} days:</strong>{' '}
                {razorpaySubReady
                  ? `Automatically renews at ${pricing?.monthly?.display || '₹299'}/month unless cancelled beforehand from Dashboard → Billing & Settings.`
                  : `Does NOT auto-renew on this deployment — you will not be charged ${pricing?.monthly?.display || '₹299'}/month unless you manually start a Monthly plan later.`}
              </li>
            </ul>
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line bg-surface p-3.5 text-[12.5px] text-ink">
            <input
              type="checkbox"
              checked={introConsentChecked}
              onChange={(e) => setIntroConsentChecked(e.target.checked)}
              className="checkbox mt-1"
            />
            <span>
              I have read and agree to the {pricing?.intro?.display || '₹9'} /{' '}
              {pricing?.intro?.days || 10}-day introductory offer terms
              {razorpaySubReady
                ? `, including automatic renewal at ${pricing?.monthly?.display || '₹299'}/month after ${pricing?.intro?.days || 10} days unless I cancel before the renewal date.`
                : '.'}
            </span>
          </label>
        </div>
      </Modal>

      {/* Standalone Simulated Demo Payment Checkout Modal (separated from Razorpay) */}
      <DemoCheckoutModal
        open={demoModalState.open}
        onClose={() => setDemoModalState((prev) => ({ ...prev, open: false }))}
        initialInterval={demoModalState.interval}
        pricing={pricing}
        introEligible={introEligible}
        busy={Boolean(activeCheckoutPlan)}
        onConfirmDemoPayment={(interval, options) => executeUpgrade(interval, options)}
      />
    </div>
  );
}
