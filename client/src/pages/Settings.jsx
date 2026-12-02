import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  Check,
  CreditCard,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Palette,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  User,
} from 'lucide-react';
import { PageHeader } from '../components/ui/Kit.jsx';
import { Alert, Button, Field, TextInput } from '../components/ui/Primitives.jsx';
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx';
import PremiumDialog from '../components/templates/PremiumDialog.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { authService } from '../services/authService.js';
import { subscriptionService } from '../services/subscriptionService.js';
import { formatDate } from '../utils/format.js';

const PASSWORD_RULES = [
  { label: 'At least 8 characters', test: (value) => value.length >= 8 },
  { label: 'Contains a letter', test: (value) => /[a-zA-Z]/.test(value) },
  { label: 'Contains a number', test: (value) => /[0-9]/.test(value) },
];

const NOTIFICATION_ROWS = [
  { id: 'publish', label: 'Portfolio publishing', description: 'Confirmations when a portfolio goes live or is unpublished.', defaultOn: true },
  { id: 'analyzer', label: 'Analyser results', description: 'A summary after each portfolio analysis run.', defaultOn: true },
  { id: 'ai', label: 'AI availability', description: 'Warnings when AI features are unavailable and downgrade to rule-based output.', defaultOn: true },
  { id: 'product', label: 'Product updates', description: 'Occasional notes about new templates and features.', defaultOn: false },
];

export default function Settings() {
  const { user, isPremium, subscription, cancelSubscription, refresh, logout } = useAuth();
  const toast = useToast();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();

  const [payments, setPayments] = useState([]);
  const [loadingPayments, setLoadingPayments] = useState(true);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [cancelSubOpen, setCancelSubOpen] = useState(false);
  const [cancellingSub, setCancellingSub] = useState(false);
  const [refreshingBilling, setRefreshingBilling] = useState(false);

  const loadPayments = useCallback(async () => {
    setLoadingPayments(true);
    try {
      const data = await subscriptionService.payments();
      setPayments(data?.payments || []);
    } catch {
      setPayments([]);
    } finally {
      setLoadingPayments(false);
    }
  }, []);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  const handleRefreshBilling = async () => {
    setRefreshingBilling(true);
    try {
      await Promise.all([refresh(), loadPayments()]);
      toast.success('Subscription & payment history refreshed.');
    } catch (err) {
      toast.error(err.message || 'Could not refresh billing status.');
    } finally {
      setRefreshingBilling(false);
    }
  };

  const handleCancelSubscription = async () => {
    setCancellingSub(true);
    try {
      await cancelSubscription();
      await loadPayments();
      setCancelSubOpen(false);
      toast.success('Auto-renewal cancelled. Your Premium access remains active until the end of your current period.');
    } catch (err) {
      toast.error(err.message || 'Could not cancel subscription.');
    } finally {
      setCancellingSub(false);
    }
  };

  const [profile, setProfile] = useState({ name: '', headline: '' });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');

  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');

  const [notifications, setNotifications] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('portiai-notifications') || 'null') || Object.fromEntries(NOTIFICATION_ROWS.map((row) => [row.id, row.defaultOn]));
    } catch {
      return Object.fromEntries(NOTIFICATION_ROWS.map((row) => [row.id, row.defaultOn]));
    }
  });

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (user) setProfile({ name: user.name || '', headline: user.headline || '' });
  }, [user]);

  useEffect(() => {
    localStorage.setItem('portiai-notifications', JSON.stringify(notifications));
  }, [notifications]);

  const passwordChecks = useMemo(() => PASSWORD_RULES.map((rule) => ({ ...rule, passed: rule.test(passwords.newPassword) })), [passwords.newPassword]);
  const passwordValid = passwordChecks.every((rule) => rule.passed) && passwords.newPassword === passwords.confirm;

  const profileDirty = user && (profile.name.trim() !== (user.name || '') || profile.headline.trim() !== (user.headline || ''));

  const saveProfile = async (event) => {
    event.preventDefault();
    setProfileError('');
    if (profile.name.trim().length < 2) {
      setProfileError('Please enter your full name (at least 2 characters).');
      return;
    }
    setSavingProfile(true);
    try {
      await authService.updateAccount({ name: profile.name.trim(), headline: profile.headline.trim() });
      await refresh();
      toast.success('Profile updated.');
    } catch (error) {
      setProfileError(error.message || 'Could not update your profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const savePassword = async (event) => {
    event.preventDefault();
    setPasswordError('');
    if (!passwords.currentPassword) {
      setPasswordError('Enter your current password.');
      return;
    }
    if (!passwordValid) {
      setPasswordError(
        passwords.newPassword !== passwords.confirm ? 'The new passwords do not match.' : 'Your new password does not meet the requirements below.'
      );
      return;
    }
    setSavingPassword(true);
    try {
      await authService.updateAccount({
        currentPassword: passwords.currentPassword,
        newPassword: passwords.newPassword,
      });
      setPasswords({ currentPassword: '', newPassword: '', confirm: '' });
      toast.success('Password changed.', { description: 'Other devices have been signed out.' });
    } catch (error) {
      setPasswordError(error.message || 'Could not change your password.');
    } finally {
      setSavingPassword(false);
    }
  };


  const toggleNotification = (id) => {
    setNotifications((current) => ({ ...current, [id]: !current[id] }));
  };

  const deleteAccount = async () => {
    setDeleteError('');
    if (!deletePassword) {
      setDeleteError('Enter your password to confirm deletion.');
      return;
    }
    setDeleting(true);
    try {
      await authService.deleteAccount(deletePassword);
      toast.success('Account deleted.');
      await logout().catch(() => {});
      navigate('/', { replace: true });
    } catch (error) {
      setDeleteError(error.message || 'Could not delete your account.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader
        title="Account and preferences"
        description="Manage your PortiAI profile, password and local preferences. Appearance and notification choices are stored in this browser."
        actions={
          <Link to="/dashboard" className="btn-secondary btn-sm">
            Back to dashboard
          </Link>
        }
      />

      {/* Profile */}
      <form onSubmit={saveProfile} className="rounded-lg border border-line bg-surface p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line bg-canvas text-accent-hover">
            <User size={16} aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-[14px] font-semibold text-ink">Profile</h2>
            <p className="mt-0.5 text-xs text-muted">Your display name appears in the dashboard. Your email is used to sign in.</p>
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Full name" htmlFor="settings-name" required>
            <TextInput
              id="settings-name"
              value={profile.name}
              maxLength={80}
              autoComplete="name"
              onChange={(event) => setProfile((current) => ({ ...current, name: event.target.value }))}
            />
          </Field>
          <Field label="Headline" htmlFor="settings-headline" hint="Shown beside your name, e.g. “Frontend developer”.">
            <TextInput
              id="settings-headline"
              value={profile.headline}
              maxLength={120}
              placeholder="Frontend developer"
              onChange={(event) => setProfile((current) => ({ ...current, headline: event.target.value }))}
            />
          </Field>
          <Field label="Email" htmlFor="settings-email" hint="Email changes are not supported yet — contact support to change it.">
            <TextInput id="settings-email" value={user?.email || ''} readOnly disabled />
          </Field>
          <Field label="Member since" htmlFor="settings-created">
            <TextInput id="settings-created" value={formatDate(user?.createdAt)} readOnly disabled />
          </Field>
        </div>

        {profileError ? (
          <p role="alert" className="mt-3 rounded-lg border border-dangerLine bg-dangerSoft px-3 py-2 text-xs text-danger">
            {profileError}
          </p>
        ) : null}

        <div className="mt-4 flex items-center justify-between gap-3">
          <p className="text-[11px] text-faint">{profileDirty ? 'You have unsaved profile changes.' : 'Profile is up to date.'}</p>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={!profileDirty || savingProfile}
              onClick={() => setProfile({ name: user?.name || '', headline: user?.headline || '' })}
            >
              Reset
            </Button>
            <Button type="submit" size="sm" loading={savingProfile} disabled={!profileDirty || savingProfile}>
              <Check size={13} aria-hidden="true" />
              Save profile
            </Button>
          </div>
        </div>
      </form>

      {/* Password */}
      <form onSubmit={savePassword} className="rounded-lg border border-line bg-surface p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line bg-canvas text-accent-hover">
            <KeyRound size={16} aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-[14px] font-semibold text-ink">Password</h2>
            <p className="mt-0.5 text-xs text-muted">Changing your password signs out every other device.</p>
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <Field label="Current password" htmlFor="current-password" required>
            <TextInput
              id="current-password"
              type={showPasswords ? 'text' : 'password'}
              value={passwords.currentPassword}
              autoComplete="current-password"
              onChange={(event) => setPasswords((current) => ({ ...current, currentPassword: event.target.value }))}
            />
          </Field>
          <Field label="New password" htmlFor="new-password" required>
            <TextInput
              id="new-password"
              type={showPasswords ? 'text' : 'password'}
              value={passwords.newPassword}
              autoComplete="new-password"
              onChange={(event) => setPasswords((current) => ({ ...current, newPassword: event.target.value }))}
            />
          </Field>
          <Field
            label="Confirm new password"
            htmlFor="confirm-password"
            required
            error={passwords.confirm && passwords.confirm !== passwords.newPassword ? 'Passwords do not match.' : undefined}
          >
            <TextInput
              id="confirm-password"
              type={showPasswords ? 'text' : 'password'}
              value={passwords.confirm}
              autoComplete="new-password"
              onChange={(event) => setPasswords((current) => ({ ...current, confirm: event.target.value }))}
            />
          </Field>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() => setShowPasswords((value) => !value)}
            className="inline-flex items-center gap-1.5 text-[11px] text-muted hover:text-ink"
          >
            {showPasswords ? <EyeOff size={12} aria-hidden="true" /> : <Eye size={12} aria-hidden="true" />}
            {showPasswords ? 'Hide passwords' : 'Show passwords'}
          </button>
          <ul className="flex flex-wrap gap-x-3 gap-y-1">
            {passwordChecks.map((rule) => (
              <li key={rule.label} className={`inline-flex items-center gap-1 text-[11px] ${rule.passed ? 'text-success' : 'text-faint'}`}>
                <Check size={10} aria-hidden="true" className={rule.passed ? '' : 'opacity-30'} />
                {rule.label}
              </li>
            ))}
          </ul>
        </div>

        {passwordError ? (
          <p role="alert" className="mt-3 rounded-lg border border-dangerLine bg-dangerSoft px-3 py-2 text-xs text-danger">
            {passwordError}
          </p>
        ) : null}

        <div className="mt-4 flex justify-end">
          <Button type="submit" size="sm" loading={savingPassword} disabled={savingPassword || !passwords.currentPassword || !passwords.newPassword}>
            <ShieldCheck size={13} aria-hidden="true" />
            Change password
          </Button>
        </div>
      </form>

      {/* Membership, Billing & Payment History */}
      <section id="billing" className="rounded-lg border border-line bg-surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line bg-canvas text-accent-hover">
              <CreditCard size={16} aria-hidden="true" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[14px] font-semibold text-ink">Membership &amp; Billing</h2>
                <span
                  data-testid="subscription-plan-badge"
                  className={`badge ${
                    isPremium
                      ? 'border-accent-line bg-accent-soft text-accent-hover'
                      : 'border-line bg-canvasAlt text-inkSoft'
                  }`}
                >
                  <Sparkles size={10} aria-hidden="true" />
                  {isPremium
                    ? `Premium · ${
                        subscription?.subscriptionPlan === 'intro'
                          ? `Intro Offer (${subscription?.planDisplayAmount || '₹9'} / 10 days)`
                          : subscription?.subscriptionPlan === 'yearly'
                            ? `Yearly (${subscription?.planDisplayAmount || '₹2,499'} / year)`
                            : `Monthly (${subscription?.planDisplayAmount || '₹299'} / month)`
                      }`
                    : 'Free Plan'}
                </span>
                {(subscription?.isSimulated || subscription?.source === 'dev') ? (
                  <span
                    data-testid="subscription-simulated-badge"
                    className="inline-flex items-center rounded-full border border-warningLine bg-warningSoft px-2.5 py-0.5 text-[11px] font-semibold text-warning"
                  >
                    Simulated Payment · No Real Charge
                  </span>
                ) : null}
              </div>
              <p className="mt-0.5 text-xs text-muted">
                {subscription?.isSimulated ||
                subscription?.source === 'dev' ||
                subscription?.billing?.upgradePath === 'development'
                  ? 'Simulated Demo Payment Mode is active — plan amounts are fetched from the backend pricing configuration and recorded as simulated transactions (no real money charged). Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to enable Razorpay Checkout.'
                  : 'All payments are processed via Razorpay Checkout and verified server-side with HMAC signatures before activating Premium.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={refreshingBilling}
              onClick={handleRefreshBilling}
            >
              <RefreshCw size={12} aria-hidden="true" />
              Refresh
            </Button>
            {!isPremium ? (
              <Button type="button" size="sm" onClick={() => setUpgradeOpen(true)}>
                <Sparkles size={12} aria-hidden="true" />
                Upgrade to Premium
              </Button>
            ) : (
              <Link to="/pricing" className="btn-secondary btn-sm">
                Change plan
              </Link>
            )}
          </div>
        </div>

        <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="subscription-details-grid">
          <div className="rounded-lg border border-line bg-canvasAlt p-3">
            <dt className="text-[11px] text-muted">Plan &amp; amount</dt>
            <dd className="mt-1 text-sm font-semibold tabular-nums text-ink" data-testid="subscription-plan-amount">
              {isPremium
                ? `${subscription?.planDisplayAmount || '₹299'} ${subscription?.planCurrency || 'INR'}`
                : '₹0 INR'}
              <span className="ml-1 text-xs font-normal text-muted">
                {isPremium
                  ? `(${subscription?.planCadence || (subscription?.subscriptionPlan === 'yearly' ? 'per year' : subscription?.subscriptionPlan === 'intro' ? 'for first 10 days' : 'per month')})`
                  : '(Free)'}
              </span>
            </dd>
          </div>
          <div className="rounded-lg border border-line bg-canvasAlt p-3">
            <dt className="text-[11px] text-muted">Current status</dt>
            <dd className="mt-1 text-sm font-semibold capitalize text-ink">
              {subscription?.status || (isPremium ? 'active' : 'free')}
              {isPremium && (subscription?.isSimulated || subscription?.source === 'dev') ? (
                <span className="ml-1.5 text-xs font-normal text-warning">(Simulated Demo)</span>
              ) : null}
            </dd>
          </div>
          <div className="rounded-lg border border-line bg-canvasAlt p-3">
            <dt className="text-[11px] text-muted">Auto-renewal</dt>
            <dd className="mt-1 text-sm font-semibold text-ink">
              {subscription?.autoRenew ? 'Enabled' : 'Off (no recurring charge)'}
            </dd>
          </div>
          <div className="rounded-lg border border-line bg-canvasAlt p-3">
            <dt className="text-[11px] text-muted">
              {subscription?.autoRenew ? 'Next billing date' : 'Premium access until'}
            </dt>
            <dd className="mt-1 text-sm font-semibold text-ink">
              {subscription?.premiumUntil ? formatDate(subscription.premiumUntil) : '—'}
            </dd>
          </div>
        </dl>

        {isPremium && subscription?.status !== 'cancelled' ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-canvasAlt px-3.5 py-2.5 text-xs">
            <span className="text-muted">
              Cancelling turns off auto-renewal immediately. Your existing portfolios and AI projects are never deleted.
            </span>
            <Button type="button" variant="ghost" size="sm" onClick={() => setCancelSubOpen(true)}>
              Cancel auto-renewal
            </Button>
          </div>
        ) : null}

        {subscription?.status === 'expired' ? (
          <div className="mt-4 rounded-lg border border-warningLine bg-warningSoft px-3.5 py-2.5 text-xs text-warning">
            Your Premium period ended on {formatDate(subscription.premiumUntil)}. All of your saved portfolios and AI projects remain intact — renew anytime to create additional portfolios or unlock Premium templates.
          </div>
        ) : null}

        <div className="mt-5 border-t border-line pt-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-muted">Payment History</h3>
            <span className="text-[11px] text-faint">{payments.length} record{payments.length === 1 ? '' : 's'}</span>
          </div>

          {loadingPayments ? (
            <p className="mt-3 text-xs text-muted">Loading payment records…</p>
          ) : payments.length === 0 ? (
            <p className="mt-3 rounded-lg border border-dashed border-lineStrong px-3.5 py-4 text-center text-xs text-muted">
              No payment transactions recorded on this account yet.
            </p>
          ) : (
            <div className="mt-3 overflow-x-auto rounded-lg border border-line" data-testid="payment-history-table">
              <table className="min-w-full divide-y divide-line text-left text-xs">
                <thead className="bg-canvasAlt text-[11px] font-medium text-muted">
                  <tr>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Plan</th>
                    <th className="px-3 py-2">Amount</th>
                    <th className="px-3 py-2">Payment Type</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Reference</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line bg-surface">
                  {payments.map((payment) => {
                    const isSimulatedRow = Boolean(payment.isSimulated || payment.provider === 'dev');
                    const displayAmount = Number(
                      payment.amount ?? Math.round((payment.amountPaise || 0) / 100)
                    ).toLocaleString('en-IN');
                    const displayCurrency = payment.currency || 'INR';

                    return (
                      <tr key={payment.id} data-testid="payment-history-row">
                        <td className="whitespace-nowrap px-3 py-2 text-muted">
                          {formatDate(payment.createdAt)}
                        </td>
                        <td className="px-3 py-2 font-medium capitalize text-ink">
                          {payment.interval || payment.plan}
                        </td>
                        <td
                          className="whitespace-nowrap px-3 py-2 font-mono font-semibold tabular-nums text-ink"
                          data-testid="payment-history-amount"
                        >
                          ₹{displayAmount}{' '}
                          <span className="text-[10.5px] font-normal text-muted">{displayCurrency}</span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2">
                          {isSimulatedRow ? (
                            <span
                              data-testid="payment-simulated-pill"
                              className="inline-flex items-center rounded-full border border-warningLine bg-warningSoft px-2 py-0.5 text-[10.5px] font-semibold text-warning"
                            >
                              Simulated Payment (Demo)
                            </span>
                          ) : payment.provider === 'razorpay' ? (
                            <span className="inline-flex items-center rounded-full border border-accent-line bg-accent-soft px-2 py-0.5 text-[10.5px] font-semibold text-accent">
                              Razorpay Checkout
                            </span>
                          ) : (
                            <span className="text-[11px] capitalize text-muted">
                              {payment.provider || '—'}
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[10.5px] font-semibold capitalize ${
                              payment.status === 'verified' || payment.status === 'captured'
                                ? 'border-successLine bg-successSoft text-success'
                                : payment.status === 'failed'
                                  ? 'border-dangerLine bg-dangerSoft text-danger'
                                  : 'border-line bg-canvasAlt text-muted'
                            }`}
                          >
                            {isSimulatedRow && payment.status === 'verified'
                              ? 'Simulated · Verified'
                              : isSimulatedRow && payment.status === 'failed'
                                ? 'Simulated · Failed'
                                : payment.status}
                          </span>
                        </td>
                        <td className="max-w-[200px] truncate px-3 py-2 font-mono text-[11px] text-faint">
                          {payment.razorpayPaymentId ||
                            payment.razorpayOrderId ||
                            payment.razorpaySubscriptionId ||
                            payment.receipt ||
                            '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Appearance */}
      <div className="rounded-lg border border-line bg-surface p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line bg-canvas text-accent">
            <Palette size={16} aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-[14px] font-semibold text-ink">Appearance</h2>
            <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-muted">
              Two themes: Light and Dark (the default). Your choice applies to every page and is remembered on this
              device. The design of a public portfolio — template, accent colour, font and section order — is set
              per portfolio in the editor.
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {[
            { id: 'light', label: 'Light', description: 'Paper-white surfaces, near-black text.', Icon: Sun },
            { id: 'dark', label: 'Dark', description: 'Near-black surfaces, off-white text.', Icon: Moon },
          ].map(({ id, label, description, Icon }) => {
            const active = theme === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTheme(id)}
                aria-pressed={active}
                className={`flex items-start gap-3 rounded-md border p-3 text-left transition-colors ${
                  active
                    ? 'border-accent-line bg-accent-soft'
                    : 'border-line bg-surface hover:border-lineStrong'
                }`}
              >
                <Icon size={16} className={`mt-0.5 shrink-0 ${active ? 'text-accent-hover' : 'text-faint'}`} aria-hidden="true" />
                <span className="min-w-0">
                  <span className={`block text-[13px] font-medium ${active ? 'text-accent-hover' : 'text-ink'}`}>{label}</span>
                  <span className="mt-0.5 block text-[11.5px] leading-5 text-muted">{description}</span>
                </span>
                {active ? <Check size={14} className="ml-auto mt-0.5 shrink-0 text-accent-hover" aria-hidden="true" /> : null}
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <Link to="/dashboard/templates" className="btn-secondary btn-sm">
            Browse templates
          </Link>
          <Link to="/dashboard/portfolios" className="btn-ghost btn-sm">
            Open a portfolio to change its design
          </Link>
        </div>
      </div>

      {/* Notifications */}
      <div className="rounded-lg border border-line bg-surface p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line bg-canvas text-accent-hover">
            <Bell size={16} aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-[14px] font-semibold text-ink">Notifications</h2>
            <p className="mt-0.5 text-xs text-muted">
              PortiAI does not send email or push notifications yet. These preferences store your intent locally and are used for
              in-app toasts.
            </p>
          </div>
        </div>
        <ul className="mt-4 divide-y divide-line">
          {NOTIFICATION_ROWS.map((row) => (
            <li key={row.id} className="flex items-start justify-between gap-4 py-3">
              <div>
                <p className="text-xs font-medium text-ink">{row.label}</p>
                <p className="mt-0.5 text-[11px] text-muted">{row.description}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(notifications[row.id])}
                aria-label={row.label}
                onClick={() => toggleNotification(row.id)}
                className={`relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors ${
                  notifications[row.id] ? 'bg-accent' : 'bg-canvasAlt'
                }`}
              >
                <span
                  className={`absolute top-0.5 h-4 w-4 rounded-full bg-surface shadow transition-transform ${
                    notifications[row.id] ? 'translate-x-[18px]' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </li>
          ))}
        </ul>
      </div>

      {/* Account / danger */}
      <div className="card border-dangerLine p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-dangerLine bg-dangerSoft text-danger">
            <AlertTriangle size={16} aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-[14px] font-semibold text-ink">Danger zone</h2>
            <p className="mt-0.5 text-xs text-muted">
              Deleting your account permanently removes every portfolio, blog post and analysis result. Published links stop
              working immediately. This cannot be undone.
            </p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] text-faint">
            Prefer a break? You can simply log out — your work stays saved.
          </p>
          <Button variant="danger" size="sm" onClick={() => setDeleteOpen(true)}>
            <Trash2 size={13} aria-hidden="true" />
            Delete account
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => {
          setDeleteOpen(false);
          setDeletePassword('');
          setDeleteError('');
        }}
        onConfirm={deleteAccount}
        busy={deleting}
        title="Delete your PortiAI account?"
        description="Every portfolio, blog post and analysis will be deleted permanently and published links will stop working. Enter your password to confirm."
        confirmLabel="Delete my account"
      >
        <div className="mt-3 space-y-2">
          <Field label="Password" htmlFor="delete-password" required>
            <TextInput
              id="delete-password"
              type="password"
              value={deletePassword}
              autoComplete="current-password"
              onChange={(event) => setDeletePassword(event.target.value)}
            />
          </Field>
          {deleteError ? (
            <p role="alert" className="text-xs text-danger">
              {deleteError}
            </p>
          ) : null}
        </div>
      </ConfirmDialog>

      {deleting ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay">
          <Loader2 size={22} className="animate-spin text-accent-hover" aria-hidden="true" />
          <span className="sr-only">Deleting account</span>
        </div>
      ) : null}

      {!user ? <Alert tone="warning" title="You are signed out">Sign in again to manage your account.</Alert> : null}

      <ConfirmDialog
        open={cancelSubOpen}
        onClose={() => setCancelSubOpen(false)}
        onConfirm={handleCancelSubscription}
        busy={cancellingSub}
        title="Cancel subscription auto-renewal?"
        description="Your Premium features remain active until the end of your current paid period, and none of your portfolios or AI projects will be deleted."
        confirmLabel="Cancel auto-renewal"
      />

      <PremiumDialog
        open={upgradeOpen}
        onClose={() => {
          setUpgradeOpen(false);
          loadPayments();
        }}
        featureTitle="Upgrade to PortiAI Premium"
        featureDescription="Unlock all 106 templates, unlimited portfolios, AI Project Builder, and Advanced AI Analysis."
      />
    </div>
  );
}
