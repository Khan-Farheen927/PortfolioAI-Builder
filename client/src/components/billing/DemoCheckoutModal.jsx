import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  FlaskConical,
  Loader2,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import Modal from '../ui/Modal.jsx';

const PLAN_LABELS = {
  intro: '10-Day Introductory Offer',
  monthly: 'Monthly Premium',
  yearly: 'Yearly Premium',
};

/**
 * Standalone Simulated Demo Payment Checkout Modal.
 *
 * Strictly separated from Razorpay (`openRazorpayModalAndVerify` / `razorpayService.js`).
 * Active ONLY when `billing.upgradePath === 'development'` (non-production when
 * Razorpay credentials are not set). Reads authoritative plan amounts fetched
 * from `GET /api/subscription/plans` and sends ONLY `{ interval, consentAccepted, simulateFailure }`
 * so the backend (`server/src/config/pricing.js`) remains the single source of truth.
 */
export default function DemoCheckoutModal({
  open,
  onClose,
  initialInterval = 'monthly',
  pricing,
  introEligible = true,
  busy = false,
  onConfirmDemoPayment,
}) {
  const [selectedInterval, setSelectedInterval] = useState(initialInterval || 'monthly');
  const [introConsent, setIntroConsent] = useState(false);
  const [simulateOutcome, setSimulateOutcome] = useState('success');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (open) {
      const safeInitial =
        initialInterval === 'intro' && !introEligible ? 'monthly' : initialInterval || 'monthly';
      setSelectedInterval(safeInitial);
      setIntroConsent(false);
      setSimulateOutcome('success');
      setErrorMessage('');
    }
  }, [open, initialInterval, introEligible]);

  if (!pricing) return null;

  const activeTier =
    selectedInterval === 'intro'
      ? pricing.intro
      : selectedInterval === 'yearly'
        ? pricing.yearly
        : pricing.monthly;

  const currency = pricing.currency || 'INR';
  const durationLabel =
    selectedInterval === 'intro'
      ? `${pricing.intro?.days || 10} days`
      : selectedInterval === 'yearly'
        ? '12 months (365 days)'
        : '1 month (30 days)';

  const requiresConsent = selectedInterval === 'intro';
  const canSubmit = !busy && Boolean(activeTier) && (!requiresConsent || introConsent);

  const handleSubmit = async () => {
    setErrorMessage('');
    try {
      await onConfirmDemoPayment(selectedInterval, {
        consentAccepted: requiresConsent ? introConsent : true,
        simulateFailure: simulateOutcome === 'failure',
      });
    } catch (err) {
      setErrorMessage(
        err?.message ||
          'Simulated demo payment failed. No charge occurred and Premium was not activated.'
      );
    }
  };

  return (
    <Modal
      open={open}
      onClose={busy ? undefined : onClose}
      title="Simulated Demo Payment Checkout"
      description="Test & Sandbox Checkout — No real money is collected or charged."
      size="md"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary"
            disabled={busy}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!canSubmit}
            data-testid="confirm-demo-payment-btn"
            className={simulateOutcome === 'failure' ? 'btn-danger' : 'btn-primary'}
          >
            {busy ? (
              <>
                <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                Processing simulated payment…
              </>
            ) : simulateOutcome === 'failure' ? (
              <>
                <XCircle size={15} aria-hidden="true" />
                Simulate Failed Payment ({activeTier?.display} {currency})
              </>
            ) : (
              <>
                <CreditCard size={15} aria-hidden="true" />
                Complete Simulated Payment · {activeTier?.display} {currency}
              </>
            )}
          </button>
        </div>
      }
    >
      <div className="space-y-4 text-[13px]" data-testid="demo-checkout-modal">
        {/* Prominent Simulated Payment Disclosure Banner */}
        <div className="flex items-start gap-2.5 rounded-lg border border-warningLine bg-warningSoft p-3 text-[12px] leading-5 text-warning">
          <FlaskConical size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">
              SIMULATED PAYMENT MODE · NO REAL CHARGE
            </p>
            <p className="mt-0.5">
              This transaction uses PortiAI&apos;s standalone Demo Payment provider (<code className="font-mono">dev</code>). No real card, UPI, or bank charge occurs. Switching to Razorpay Test or Live Mode requires only setting <code className="font-mono">RAZORPAY_KEY_ID</code> and <code className="font-mono">RAZORPAY_KEY_SECRET</code>.
            </p>
          </div>
        </div>

        {/* Plan Selector */}
        <div>
          <p className="mb-2 text-[11.5px] font-semibold uppercase tracking-wider text-muted">
            1. Select Plan (Server-Verified Pricing)
          </p>
          <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Demo checkout plan">
            {introEligible && pricing.intro ? (
              <button
                type="button"
                role="radio"
                aria-checked={selectedInterval === 'intro'}
                onClick={() => {
                  setSelectedInterval('intro');
                  setErrorMessage('');
                }}
                data-testid="demo-plan-intro"
                className={`rounded-lg border p-3 text-left transition-colors ${
                  selectedInterval === 'intro'
                    ? 'border-accent bg-accent-soft/60'
                    : 'border-line bg-surface hover:border-lineStrong'
                }`}
              >
                <span className="badge-premium mb-1">10-Day Offer</span>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-ink">
                  {pricing.intro.display}
                </p>
                <p className="text-[11px] text-muted">{pricing.intro.cadenceLabel}</p>
              </button>
            ) : null}

            <button
              type="button"
              role="radio"
              aria-checked={selectedInterval === 'monthly'}
              onClick={() => {
                setSelectedInterval('monthly');
                setErrorMessage('');
              }}
              data-testid="demo-plan-monthly"
              className={`rounded-lg border p-3 text-left transition-colors ${
                selectedInterval === 'monthly'
                  ? 'border-accent bg-accent-soft/60'
                  : 'border-line bg-surface hover:border-lineStrong'
              }`}
            >
              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">
                Monthly
              </span>
              <p className="mt-1 text-lg font-bold tabular-nums text-ink">
                {pricing.monthly.display}
              </p>
              <p className="text-[11px] text-muted">{pricing.monthly.cadenceLabel}</p>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={selectedInterval === 'yearly'}
              onClick={() => {
                setSelectedInterval('yearly');
                setErrorMessage('');
              }}
              data-testid="demo-plan-yearly"
              className={`rounded-lg border p-3 text-left transition-colors ${
                selectedInterval === 'yearly'
                  ? 'border-accent bg-accent-soft/60'
                  : 'border-line bg-surface hover:border-lineStrong'
              }`}
            >
              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-accent">
                {pricing.yearly.savingPercent > 0
                  ? `Save ${pricing.yearly.savingPercent}%`
                  : 'Yearly'}
              </span>
              <p className="mt-1 text-lg font-bold tabular-nums text-ink">
                {pricing.yearly.display}
              </p>
              <p className="text-[11px] text-muted">{pricing.yearly.cadenceLabel}</p>
            </button>
          </div>
        </div>

        {/* Authoritative Order Summary */}
        <div
          className="rounded-xl border border-line bg-canvasAlt p-4"
          data-testid="demo-order-summary"
        >
          <div className="flex items-center justify-between border-b border-line pb-2.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted">
              Simulated Order Summary
            </span>
            <span className="rounded-full border border-accent-line bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent">
              Simulated Transaction
            </span>
          </div>

          <dl className="mt-3 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <dt className="text-muted">Selected Plan</dt>
              <dd className="font-semibold text-ink">
                PortiAI {PLAN_LABELS[selectedInterval] || 'Monthly Premium'}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-muted">Access Period</dt>
              <dd className="text-inkSoft">{durationLabel}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-muted">Payment Provider</dt>
              <dd className="font-mono text-[11px] text-inkSoft">
                Demo Sandbox (Simulated · No Real Charge)
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-muted">Price Source</dt>
              <dd className="flex items-center gap-1 text-inkSoft">
                <ShieldCheck size={12} className="text-accent" aria-hidden="true" />
                Backend Verified (<code className="font-mono text-[11px]">pricing.js</code>)
              </dd>
            </div>
            <div className="flex items-center justify-between border-t border-line pt-2.5 text-sm">
              <dt className="font-semibold text-ink">Simulated Payment Amount</dt>
              <dd
                className="text-base font-bold tabular-nums text-ink"
                data-testid="demo-checkout-amount"
              >
                {activeTier?.display}{' '}
                <span className="text-xs font-semibold text-muted">{currency}</span>
              </dd>
            </div>
          </dl>
        </div>

        {/* Intro Offer Explicit Consent */}
        {requiresConsent && pricing.intro ? (
          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-accent-line bg-accent-soft/40 p-3 text-xs leading-5 text-ink">
            <input
              type="checkbox"
              checked={introConsent}
              onChange={(e) => setIntroConsent(e.target.checked)}
              className="checkbox mt-0.5"
              data-testid="demo-intro-consent"
            />
            <span>
              I confirm this <strong>{pricing.intro.display} {currency}</strong> simulated {pricing.intro.days}-day introductory pass. No automatic renewal or real charge will occur.
            </span>
          </label>
        ) : null}

        {/* Demo Transaction Outcome Selector (Approve vs Fail) */}
        <div>
          <p className="mb-2 text-[11.5px] font-semibold uppercase tracking-wider text-muted">
            2. Demo Transaction Outcome
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                setSimulateOutcome('success');
                setErrorMessage('');
              }}
              data-testid="demo-outcome-success"
              className={`flex items-start gap-2.5 rounded-lg border p-3 text-left text-xs transition-colors ${
                simulateOutcome === 'success'
                  ? 'border-accent bg-accent-soft/50 text-ink'
                  : 'border-line bg-surface text-inkSoft hover:border-lineStrong'
              }`}
            >
              <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
              <div>
                <p className="font-semibold text-ink">Simulate Approved Payment</p>
                <p className="mt-0.5 text-[11px] text-muted">
                  Records {activeTier?.display} {currency} as simulated &amp; activates Premium.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setSimulateOutcome('failure');
                setErrorMessage('');
              }}
              data-testid="demo-outcome-failure"
              className={`flex items-start gap-2.5 rounded-lg border p-3 text-left text-xs transition-colors ${
                simulateOutcome === 'failure'
                  ? 'border-dangerLine bg-dangerSoft text-danger'
                  : 'border-line bg-surface text-inkSoft hover:border-lineStrong'
              }`}
            >
              <XCircle size={15} className="mt-0.5 shrink-0 text-danger" aria-hidden="true" />
              <div>
                <p className="font-semibold text-ink">Simulate Failed Payment</p>
                <p className="mt-0.5 text-[11px] text-muted">
                  Logs failed demo attempt — Premium stays locked.
                </p>
              </div>
            </button>
          </div>
        </div>

        {errorMessage ? (
          <div
            className="flex items-start gap-2 rounded-lg border border-dangerLine bg-dangerSoft p-3 text-xs leading-5 text-danger"
            role="alert"
            data-testid="demo-checkout-error"
          >
            <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
            <p>{errorMessage}</p>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
