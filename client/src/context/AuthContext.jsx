import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { authService } from '../services/authService.js';
import { subscriptionService, openRazorpayModalAndVerify } from '../services/subscriptionService.js';
import { ApiError } from '../services/api.js';

const AuthContext = createContext(null);

/** Shape used before the first status call resolves. Never grants premium. */
const UNKNOWN_SUBSCRIPTION = {
  plan: 'free',
  isPremium: false,
  label: 'Free',
  premiumSince: null,
  premiumUntil: null,
  source: 'none',
  subscriptionPlan: 'free',
  subscriptionStatus: 'none',
  autoRenew: false,
  cancelAtPeriodEnd: false,
  nextBillingAt: null,
  introUsed: false,
  introEligible: true,
  limits: {
    maxPortfolios: 1,
    freeTemplates: 6,
    totalTemplates: 106,
  },
  features: {
    multiplePortfolios: false,
    premiumTemplates: false,
    advancedCustomization: false,
    advancedAiGeneration: false,
    advancedAnalyzer: false,
    aiProjectBuilder: false,
    pdfExport: true,
    publicSharing: true,
    livePreview: true,
  },
  templates: null,
  billing: {
    providerConfigured: false,
    razorpayConfigured: false,
    razorpaySubscriptionConfigured: false,
    checkoutConfigured: false,
    devUpgradeEnabled: false,
    upgradePath: 'operator',
    paymentRequired: false,
  },
};

const POLL_INTERVAL_MS = 45_000;

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [stats, setStats] = useState({ portfolios: 0, published: 0 });
  const [subscription, setSubscription] = useState(UNKNOWN_SUBSCRIPTION);
  const [subscriptionLoading, setSubscriptionLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const userRef = useRef(null);
  userRef.current = user;

  const applySession = useCallback((data) => {
    if (data?.user) setUser(data.user);
    if (data?.stats) setStats(data.stats);
    if (data?.subscription) setSubscription((current) => ({ ...current, ...data.subscription }));
  }, []);

  const refresh = useCallback(async () => {
    try {
      const data = await authService.me();
      applySession(data);
      return data.user;
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) {
        console.error('[auth] session check failed:', error.message);
      }
      setUser(null);
      setStats({ portfolios: 0, published: 0 });
      setSubscription(UNKNOWN_SUBSCRIPTION);
      return null;
    } finally {
      setLoading(false);
    }
  }, [applySession]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const refreshSubscription = useCallback(async () => {
    if (!userRef.current) return null;
    setSubscriptionLoading(true);
    try {
      const data = await subscriptionService.status();
      if (data?.subscription) setSubscription((current) => ({ ...current, ...data.subscription }));
      return data?.subscription || null;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setSubscription(UNKNOWN_SUBSCRIPTION);
      }
      return null;
    } finally {
      setSubscriptionLoading(false);
    }
  }, []);

  /**
   * Starts a checkout for `intro` | `monthly` | `yearly`.
   *
   * - `mode === 'razorpay'`: opens Razorpay Checkout.js and verifies the HMAC
   *   signature on `/api/subscription/verify` before updating state.
   * - `mode === 'checkout'`: returns hosted checkout URL (activated via webhook).
   * - `mode === 'activated'`: non-production development switch.
   */
  const upgrade = useCallback(
    async (interval = 'monthly', options = {}) => {
      const result = await subscriptionService.checkout(interval, options);

      if (result?.mode === 'razorpay') {
        const outcome = await openRazorpayModalAndVerify(result);
        if (outcome.mode === 'cancelled') {
          return { mode: 'cancelled', interval };
        }
        if (outcome.subscription) {
          setSubscription((current) => ({ ...current, ...outcome.subscription }));
        }
        if (outcome.user) {
          setUser((current) => (current ? { ...current, ...outcome.user } : outcome.user));
        }
        const confirmed = await refreshSubscription();
        return {
          mode: 'activated',
          activation: 'razorpay',
          payment: outcome.payment || null,
          subscription: confirmed || outcome.subscription || null,
          interval,
        };
      }

      if (result?.mode === 'checkout') {
        return { mode: 'checkout', url: result.url, interval };
      }

      if (result?.subscription) {
        setSubscription((current) => ({ ...current, ...result.subscription }));
      }
      if (result?.user) {
        setUser((current) => (current ? { ...current, ...result.user } : result.user));
      }
      const confirmed = await refreshSubscription();
      return {
        mode: 'activated',
        activation: result?.activation || 'development',
        subscription: confirmed || result.subscription || null,
        interval,
      };
    },
    [refreshSubscription]
  );

  const cancelSubscription = useCallback(async () => {
    const result = await subscriptionService.cancel();
    if (result?.subscription) {
      setSubscription((current) => ({ ...current, ...result.subscription }));
    }
    if (result?.user) {
      setUser((current) => (current ? { ...current, ...result.user } : result.user));
    }
    await refreshSubscription();
    return result;
  }, [refreshSubscription]);

  useEffect(() => {
    if (!user) {
      setSubscription(UNKNOWN_SUBSCRIPTION);
      return undefined;
    }
    const onFocus = () => {
      if (document.visibilityState === 'visible') refreshSubscription();
    };
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') refreshSubscription();
    }, POLL_INTERVAL_MS);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [user, refreshSubscription]);

  const login = useCallback(
    async (credentials) => {
      const data = await authService.login(credentials);
      applySession(data);
      if (data.subscription) setSubscription((current) => ({ ...current, ...data.subscription }));
      authService.me().then(applySession).catch(() => {});
      return data.user;
    },
    [applySession]
  );

  const register = useCallback(
    async (payload) => {
      const data = await authService.register(payload);
      applySession(data);
      setStats({ portfolios: 0, published: 0 });
      return data.user;
    },
    [applySession]
  );

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      setUser(null);
      setStats({ portfolios: 0, published: 0 });
      setSubscription(UNKNOWN_SUBSCRIPTION);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      stats,
      loading,
      login,
      register,
      logout,
      refresh,
      setStats,
      subscription,
      subscriptionLoading,
      isPremium: Boolean(subscription?.isPremium),
      isAdmin: user?.role === 'ADMIN',
      refreshSubscription,
      upgrade,
      cancelSubscription,
    }),
    [
      user,
      stats,
      loading,
      login,
      register,
      logout,
      refresh,
      subscription,
      subscriptionLoading,
      refreshSubscription,
      upgrade,
      cancelSubscription,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
