import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User } from '../models/User.js';
import { Portfolio } from '../models/Portfolio.js';
import { GeneratedProject } from '../models/GeneratedProject.js';
import { Payment } from '../models/Payment.js';
import { TemplateConfig } from '../models/TemplateConfig.js';
import { AdminAuditLog } from '../models/AdminAuditLog.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  resolveEntitlements,
  activatePremium,
} from '../services/subscriptionService.js';
import {
  listMergedTemplates,
  resolveEffectiveTemplate,
} from '../services/templateConfigService.js';
import { recordAdminAudit } from '../services/auditLogService.js';
import {
  TEMPLATE_CATALOGUE,
  TEMPLATE_IDS,
  PREMIUM_TEMPLATE_IDS,
  FREE_TEMPLATE_IDS,
} from '../utils/portfolioDefaults.js';
import { signSessionToken, setSessionCookie } from '../middleware/auth.js';

const ID_PATTERN = /^[a-f0-9]{24}$/i;
const BCRYPT_ROUNDS = 12;

const escapeRegex = (value) => String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const summarizeEntitlement = (user) => {
  const ent = resolveEntitlements(user);
  return {
    plan: ent.plan,
    isPremium: ent.isPremium,
    label: ent.label,
    subscriptionPlan: ent.subscriptionPlan,
    subscriptionStatus: ent.subscriptionStatus,
    premiumSince: ent.premiumSince,
    premiumUntil: ent.premiumUntil,
    expired: ent.expired,
    source: ent.source,
    autoRenew: ent.autoRenew,
    cancelAtPeriodEnd: ent.cancelAtPeriodEnd,
    cancelledAt: ent.cancelledAt,
    nextBillingAt: ent.nextBillingAt,
    introUsed: ent.introUsed,
  };
};

const serializeAdminPayment = (payment, owner = null) => ({
  id: payment._id.toString(),
  userId: payment.userId?.toString?.() || '',
  user: owner
    ? {
        id: owner._id?.toString?.() || owner.id || '',
        name: owner.name || '',
        email: owner.email || '',
        plan: owner.plan || 'free',
      }
    : null,
  provider: payment.provider || 'razorpay',
  mode: payment.mode || 'order',
  isSimulated: payment.provider === 'dev',
  interval: payment.interval,
  amount: payment.amount,
  amountPaise: payment.amountPaise,
  currency: payment.currency || 'INR',
  status: payment.status,
  receipt: payment.receipt || '',
  razorpayOrderId: payment.razorpayOrderId || null,
  razorpayPaymentId: payment.razorpayPaymentId || null,
  razorpaySubscriptionId: payment.razorpaySubscriptionId || null,
  verified: Boolean(payment.razorpaySignatureVerified),
  autoRenew: Boolean(payment.autoRenew),
  consentAccepted: Boolean(payment.consentAccepted),
  recurringAmount: payment.recurringAmount ?? null,
  periodStart: payment.periodStart || null,
  periodEnd: payment.periodEnd || null,
  failureCode: payment.failureCode || '',
  failureReason: payment.failureReason || '',
  description: payment.description || '',
  createdAt: payment.createdAt,
  updatedAt: payment.updatedAt,
});

const buildOverviewBuckets = (rangeKey = '30d', now = new Date()) => {
  const buckets = [];
  if (rangeKey === '12m') {
    for (let i = 11; i >= 0; i -= 1) {
      const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i + 1, 1));
      const key = `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, '0')}`;
      const label = start.toLocaleString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
      buckets.push({ key, label, start, end });
    }
    const spanMs = 365 * 24 * 60 * 60 * 1000;
    const rangeStart = buckets[0].start;
    return {
      range: '12m',
      buckets,
      rangeStart,
      prevRangeStart: new Date(rangeStart.getTime() - spanMs),
    };
  }

  if (rangeKey === '90d') {
    // 13 weekly buckets covering 91 days for clean readability
    const dayMs = 24 * 60 * 60 * 1000;
    const endDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
    for (let w = 12; w >= 0; w -= 1) {
      const end = new Date(endDay.getTime() - w * 7 * dayMs);
      const start = new Date(end.getTime() - 7 * dayMs);
      const key = start.toISOString().slice(0, 10);
      const label = start.toLocaleString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
      buckets.push({ key, label, start, end });
    }
    const rangeStart = buckets[0].start;
    return {
      range: '90d',
      buckets,
      rangeStart,
      prevRangeStart: new Date(rangeStart.getTime() - 91 * dayMs),
    };
  }

  const days = rangeKey === '7d' ? 7 : 30;
  const normalizedRange = rangeKey === '7d' ? '7d' : '30d';
  const dayMs = 24 * 60 * 60 * 1000;
  const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  for (let i = days - 1; i >= 0; i -= 1) {
    const start = new Date(todayStart.getTime() - i * dayMs);
    const end = new Date(start.getTime() + dayMs);
    const key = start.toISOString().slice(0, 10);
    const label =
      days === 7
        ? start.toLocaleString('en-US', { weekday: 'short', day: 'numeric', timeZone: 'UTC' })
        : start.toLocaleString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    buckets.push({ key, label, start, end });
  }
  const rangeStart = buckets[0].start;
  return {
    range: normalizedRange,
    buckets,
    rangeStart,
    prevRangeStart: new Date(rangeStart.getTime() - days * dayMs),
  };
};

/**
 * GET /api/admin/overview — Live platform statistics, time-series analytics, and recent activity.
 * Every count, trend, and chart bucket comes directly from MongoDB (never fake data).
 */
export const getAdminOverview = asyncHandler(async (req, res) => {
  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const requestedRange = ['7d', '30d', '90d', '12m'].includes(req.query?.range)
    ? req.query.range
    : '30d';
  const { range, buckets, rangeStart, prevRangeStart } = buildOverviewBuckets(requestedRange, now);

  const [
    allUsers,
    allPortfoliosMeta,
    totalPortfolios,
    publishedPortfolios,
    totalAiProjects,
    openAiIssues,
    paymentStatsAgg,
    monthlyRevenueAgg,
    rangePayments,
    recentUsersDocs,
    recentPortfoliosDocs,
    recentPublishedDocs,
    recentPaymentsDocs,
    recentSubscribersDocs,
    recentAuditDocs,
  ] = await Promise.all([
    User.find({})
      .select(
        'name email role accountStatus plan premiumUntil subscriptionPlan subscriptionStatus autoRenew cancelAtPeriodEnd createdAt updatedAt lastLoginAt'
      )
      .lean(),
    Portfolio.find({ createdAt: { $gte: prevRangeStart } })
      .select('published publishedAt createdAt updatedAt')
      .lean(),
    Portfolio.countDocuments({}),
    Portfolio.countDocuments({ published: true }),
    GeneratedProject.countDocuments({}),
    GeneratedProject.countDocuments({ 'issueReport.status': { $in: ['open', 'investigating'] } }),
    Payment.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          totalAmount: {
            $sum: {
              $cond: [{ $in: ['$provider', ['razorpay', 'webhook']] }, '$amount', 0],
            },
          },
          simulatedAmount: {
            $sum: {
              $cond: [{ $eq: ['$provider', 'dev'] }, '$amount', 0],
            },
          },
        },
      },
    ]),
    Payment.aggregate([
      {
        $match: {
          status: { $in: ['captured', 'verified'] },
          provider: { $in: ['razorpay', 'webhook'] },
          createdAt: { $gte: thirtyDaysAgo },
        },
      },
      {
        $group: {
          _id: null,
          revenue30d: { $sum: '$amount' },
          count30d: { $sum: 1 },
        },
      },
    ]),
    Payment.find({
      status: { $in: ['captured', 'verified'] },
      provider: { $in: ['razorpay', 'webhook'] },
      createdAt: { $gte: prevRangeStart },
    })
      .select('amount interval status createdAt userId')
      .lean(),
    User.find({}).sort({ createdAt: -1 }).limit(6),
    Portfolio.find({}).sort({ updatedAt: -1 }).limit(6),
    Portfolio.find({ published: true }).sort({ publishedAt: -1, updatedAt: -1 }).limit(6),
    Payment.find({}).sort({ createdAt: -1 }).limit(6),
    User.find({
      $or: [
        { plan: 'premium' },
        { subscriptionStatus: { $in: ['active', 'cancelled', 'expired'] } },
      ],
    })
      .sort({ updatedAt: -1 })
      .limit(6),
    AdminAuditLog.find({}).sort({ createdAt: -1 }).limit(8),
  ]);

  let premiumUsers = 0;
  let freeUsers = 0;
  let activeUsers = 0;
  let activeSubscriptions = 0;
  let cancelledSubscriptions = 0;
  let expiredSubscriptions = 0;
  let adminUsers = 0;
  let suspendedUsers = 0;

  let newUsersCurrent = 0;
  let newUsersPrev = 0;

  for (const u of allUsers) {
    if (u.role === 'ADMIN') adminUsers += 1;
    if (u.accountStatus === 'suspended') suspendedUsers += 1;

    const lastActive = u.lastLoginAt ? new Date(u.lastLoginAt) : u.createdAt ? new Date(u.createdAt) : null;
    if (u.accountStatus !== 'suspended' && lastActive && lastActive >= thirtyDaysAgo) {
      activeUsers += 1;
    }

    if (u.createdAt) {
      const created = new Date(u.createdAt);
      if (created >= rangeStart) newUsersCurrent += 1;
      else if (created >= prevRangeStart) newUsersPrev += 1;
    }

    const ent = resolveEntitlements(u);
    if (ent.isPremium) {
      premiumUsers += 1;
      if (ent.cancelAtPeriodEnd || ent.subscriptionStatus === 'cancelled') {
        cancelledSubscriptions += 1;
      } else {
        activeSubscriptions += 1;
      }
    } else {
      freeUsers += 1;
      if (ent.expired || u.subscriptionStatus === 'expired') {
        expiredSubscriptions += 1;
      }
    }
  }

  let verifiedCount = 0;
  let failedCount = 0;
  let refundedCount = 0;
  let totalTransactions = 0;
  let verifiedRevenueInr = 0;

  for (const row of paymentStatsAgg) {
    totalTransactions += row.count || 0;
    if (row._id === 'verified' || row._id === 'captured') {
      verifiedCount += row.count || 0;
      verifiedRevenueInr += row.totalAmount || 0;
    } else if (row._id === 'failed') {
      failedCount += row.count || 0;
    } else if (row._id === 'refunded') {
      refundedCount += row.count || 0;
    }
  }

  const ownerIds = [
    ...new Set([
      ...recentPortfoliosDocs.map((p) => p.userId?.toString()).filter(Boolean),
      ...recentPublishedDocs.map((p) => p.userId?.toString()).filter(Boolean),
      ...recentPaymentsDocs.map((p) => p.userId?.toString()).filter(Boolean),
    ]),
  ];
  const ownersList = ownerIds.length
    ? await User.find({ _id: { $in: ownerIds } }).select('name email plan').lean()
    : [];
  const ownerMap = new Map(ownersList.map((o) => [o._id.toString(), o]));

  // Compute real time-series buckets for the requested range
  let baselineUsersBeforeRange = allUsers.filter(
    (u) => u.createdAt && new Date(u.createdAt) < rangeStart
  ).length;
  let runningCumulativeUsers = baselineUsersBeforeRange;

  const userGrowth = [];
  const portfolioCreation = [];
  const revenueSeries = [];
  const subscriptionGrowth = [];

  let portfoliosCurrent = 0;
  let portfoliosPrev = 0;
  let publishedCurrent = 0;
  let publishedPrev = 0;
  let revenueCurrent = 0;
  let revenuePrev = 0;
  let subsCurrent = 0;
  let subsPrev = 0;

  for (const p of allPortfoliosMeta) {
    const c = p.createdAt ? new Date(p.createdAt) : null;
    if (c && c >= rangeStart) portfoliosCurrent += 1;
    else if (c && c >= prevRangeStart) portfoliosPrev += 1;

    if (p.published) {
      const pubDate = p.publishedAt ? new Date(p.publishedAt) : c;
      if (pubDate && pubDate >= rangeStart) publishedCurrent += 1;
      else if (pubDate && pubDate >= prevRangeStart) publishedPrev += 1;
    }
  }

  for (const pay of rangePayments) {
    const c = pay.createdAt ? new Date(pay.createdAt) : null;
    if (c && c >= rangeStart) {
      revenueCurrent += Number(pay.amount) || 0;
      subsCurrent += 1;
    } else if (c && c >= prevRangeStart) {
      revenuePrev += Number(pay.amount) || 0;
      subsPrev += 1;
    }
  }

  for (const bucket of buckets) {
    const usersInBucket = allUsers.filter((u) => {
      if (!u.createdAt) return false;
      const t = new Date(u.createdAt);
      return t >= bucket.start && t < bucket.end;
    }).length;
    runningCumulativeUsers += usersInBucket;
    userGrowth.push({
      key: bucket.key,
      label: bucket.label,
      count: usersInBucket,
      cumulative: runningCumulativeUsers,
    });

    const createdInBucket = allPortfoliosMeta.filter((p) => {
      if (!p.createdAt) return false;
      const t = new Date(p.createdAt);
      return t >= bucket.start && t < bucket.end;
    }).length;

    const publishedInBucket = allPortfoliosMeta.filter((p) => {
      if (!p.published) return false;
      const t = new Date(p.publishedAt || p.createdAt);
      return t >= bucket.start && t < bucket.end;
    }).length;

    portfolioCreation.push({
      key: bucket.key,
      label: bucket.label,
      created: createdInBucket,
      published: publishedInBucket,
    });

    const paymentsInBucket = rangePayments.filter((pay) => {
      if (!pay.createdAt) return false;
      const t = new Date(pay.createdAt);
      return t >= bucket.start && t < bucket.end;
    });
    const revSum = paymentsInBucket.reduce((acc, pay) => acc + (Number(pay.amount) || 0), 0);
    revenueSeries.push({
      key: bucket.key,
      label: bucket.label,
      revenue: revSum,
      count: paymentsInBucket.length,
    });

    subscriptionGrowth.push({
      key: bucket.key,
      label: bucket.label,
      newSubscriptions: paymentsInBucket.length,
    });
  }

  const calcDelta = (curr, prev) => ({
    current: curr,
    previous: prev,
    diff: curr - prev,
    percent: prev > 0 ? Math.round(((curr - prev) / prev) * 100) : curr > 0 ? 100 : 0,
  });

  const activityItems = [
    ...recentUsersDocs.map((u) => ({
      id: `user-${u._id}`,
      type: 'signup',
      title: `${u.name} registered`,
      detail: `${u.email} · ${u.role === 'ADMIN' ? 'ADMIN' : 'USER'}`,
      timestamp: u.createdAt,
      link: '/admin/users',
    })),
    ...recentPortfoliosDocs.map((p) => {
      const owner = ownerMap.get(p.userId?.toString());
      return {
        id: `portfolio-${p._id}`,
        type: p.published ? 'portfolio_published' : 'portfolio_updated',
        title: p.published ? `Published "${p.title}"` : `Updated draft "${p.title}"`,
        detail: owner ? `${owner.name} (${owner.email})` : `Template: ${p.templateId}`,
        timestamp: p.published ? p.publishedAt || p.updatedAt : p.updatedAt,
        link: '/admin/portfolios',
      };
    }),
    ...recentPaymentsDocs.map((pay) => {
      const owner = ownerMap.get(pay.userId?.toString());
      return {
        id: `payment-${pay._id}`,
        type: 'payment',
        title: `Payment ₹${pay.amount} (${pay.status})`,
        detail: `${owner ? owner.email : 'Account'} · ${pay.interval} plan`,
        timestamp: pay.createdAt,
        link: '/admin/payments',
      };
    }),
  ]
    .sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0))
    .slice(0, 10);

  const recentAuditFormatted = recentAuditDocs.map((log) => log.toAdminJSON());

  res.json({
    success: true,
    data: {
      range,
      metrics: {
        users: {
          total: allUsers.length,
          active: activeUsers,
          free: freeUsers,
          premium: premiumUsers,
          admins: adminUsers,
          suspended: suspendedUsers,
        },
        subscriptions: {
          active: activeSubscriptions,
          cancelled: cancelledSubscriptions,
          expired: expiredSubscriptions,
        },
        portfolios: {
          total: totalPortfolios,
          published: publishedPortfolios,
          drafts: Math.max(0, totalPortfolios - publishedPortfolios),
        },
        aiProjects: {
          total: totalAiProjects,
          openIssues: openAiIssues,
        },
        payments: {
          totalTransactions,
          verifiedCount,
          failedCount,
          refundedCount,
          verifiedRevenueInr,
          revenueLast30DaysInr: monthlyRevenueAgg[0]?.revenue30d || 0,
          verifiedLast30DaysCount: monthlyRevenueAgg[0]?.count30d || 0,
          currency: 'INR',
        },
        trends: {
          range,
          users: calcDelta(newUsersCurrent, newUsersPrev),
          portfolios: calcDelta(portfoliosCurrent, portfoliosPrev),
          published: calcDelta(publishedCurrent, publishedPrev),
          revenue: calcDelta(revenueCurrent, revenuePrev),
          subscriptions: calcDelta(subsCurrent, subsPrev),
        },
      },
      analytics: {
        range,
        userGrowth,
        portfolioCreation,
        revenueSeries,
        planDistribution: {
          free: freeUsers,
          premium: premiumUsers,
          total: allUsers.length,
        },
        subscriptionGrowth,
      },
      recentFeeds: {
        registrations: recentUsersDocs.map((u) => ({
          id: u._id.toString(),
          name: u.name,
          email: u.email,
          role: u.role,
          plan: summarizeEntitlement(u)?.plan || u.plan || 'free',
          timestamp: u.createdAt,
          link: '/admin/users',
        })),
        publications: recentPublishedDocs.map((p) => {
          const owner = ownerMap.get(p.userId?.toString());
          return {
            id: p._id.toString(),
            title: p.title,
            slug: p.slug,
            templateId: p.templateId,
            ownerName: owner?.name || 'User',
            ownerEmail: owner?.email || '',
            timestamp: p.publishedAt || p.updatedAt,
            link: '/admin/portfolios',
          };
        }),
        payments: recentPaymentsDocs.map((pay) => {
          const owner = ownerMap.get(pay.userId?.toString());
          return {
            id: pay._id.toString(),
            amount: pay.amount,
            currency: pay.currency || 'INR',
            status: pay.status,
            interval: pay.interval,
            ownerName: owner?.name || 'User',
            ownerEmail: owner?.email || '',
            timestamp: pay.createdAt,
            link: '/admin/payments',
          };
        }),
        subscriptions: recentSubscribersDocs.map((u) => {
          const ent = summarizeEntitlement(u);
          return {
            id: u._id.toString(),
            name: u.name,
            email: u.email,
            plan: ent.plan,
            interval: ent.subscriptionPlan || 'monthly',
            status: ent.subscriptionStatus || (ent.isPremium ? 'active' : 'free'),
            timestamp: u.updatedAt || u.createdAt,
            link: '/admin/subscriptions',
          };
        }),
        adminActions: recentAuditFormatted.map((log) => ({
          id: log.id,
          adminEmail: log.adminEmail,
          action: log.action,
          targetSummary: log.targetSummary,
          timestamp: log.createdAt,
          link: '/admin/settings',
        })),
      },
      recentUsers: recentUsersDocs.map((u) => ({
        ...u.toAdminJSON(),
        entitlement: summarizeEntitlement(u),
      })),
      recentActivity: activityItems,
      recentAuditLogs: recentAuditFormatted,
    },
  });
});

/**
 * GET /api/admin/users — Searchable, filterable user management directory.
 */
export const listAdminUsers = asyncHandler(async (req, res) => {
  const {
    q = '',
    role = 'all',
    plan = 'all',
    status = 'all',
    page = '1',
    limit = '50',
  } = req.query;

  const query = {};
  if (role === 'ADMIN' || role === 'USER') query.role = role;
  if (status === 'active' || status === 'suspended') query.accountStatus = status;

  const trimmed = String(q || '').trim().slice(0, 80);
  if (trimmed) {
    const rx = new RegExp(escapeRegex(trimmed), 'i');
    query.$or = [{ name: rx }, { email: rx }, { headline: rx }];
  }

  const now = new Date();
  if (plan === 'premium') {
    query.plan = 'premium';
    query.$and = [
      ...(query.$and || []),
      { $or: [{ premiumUntil: null }, { premiumUntil: { $gt: now } }] },
    ];
  } else if (plan === 'free') {
    query.$and = [
      ...(query.$and || []),
      { $or: [{ plan: { $ne: 'premium' } }, { premiumUntil: { $lte: now } }] },
    ];
  }

  const pageNum = Math.max(1, Number.parseInt(String(page), 10) || 1);
  const limitNum = Math.min(100, Math.max(1, Number.parseInt(String(limit), 10) || 50));

  const [users, totalMatching] = await Promise.all([
    User.find(query)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    User.countDocuments(query),
  ]);

  const userIds = users.map((u) => u._id);
  const [portfolioCounts, projectCounts] = await Promise.all([
    userIds.length
      ? Portfolio.aggregate([
          { $match: { userId: { $in: userIds } } },
          {
            $group: {
              _id: '$userId',
              total: { $sum: 1 },
              published: { $sum: { $cond: ['$published', 1, 0] } },
            },
          },
        ])
      : [],
    userIds.length
      ? GeneratedProject.aggregate([
          { $match: { userId: { $in: userIds } } },
          { $group: { _id: '$userId', total: { $sum: 1 } } },
        ])
      : [],
  ]);

  const pMap = new Map(portfolioCounts.map((r) => [r._id.toString(), r]));
  const gMap = new Map(projectCounts.map((r) => [r._id.toString(), r.total]));

  res.json({
    success: true,
    data: {
      users: users.map((u) => {
        const uid = u._id.toString();
        const pStats = pMap.get(uid) || { total: 0, published: 0 };
        return {
          ...u.toAdminJSON(),
          entitlement: summarizeEntitlement(u),
          counts: {
            portfolios: pStats.total,
            publishedPortfolios: pStats.published,
            aiProjects: gMap.get(uid) || 0,
          },
        };
      }),
      pagination: {
        page: pageNum,
        limit: limitNum,
        total: totalMatching,
        pages: Math.max(1, Math.ceil(totalMatching / limitNum)),
      },
    },
  });
});

/**
 * GET /api/admin/users/:id — Detailed administrative user profile view.
 */
export const getAdminUserDetail = asyncHandler(async (req, res) => {
  if (!ID_PATTERN.test(String(req.params.id))) throw ApiError.badRequest('Invalid user id.');
  const user = await User.findById(req.params.id);
  if (!user) throw ApiError.notFound('User not found.');

  const [portfolios, aiProjectsCount, payments] = await Promise.all([
    Portfolio.find({ userId: user._id }).sort({ updatedAt: -1 }).limit(30),
    GeneratedProject.countDocuments({ userId: user._id }),
    Payment.find({ userId: user._id }).sort({ createdAt: -1 }).limit(20),
  ]);

  res.json({
    success: true,
    data: {
      user: user.toAdminJSON(),
      entitlement: summarizeEntitlement(user),
      counts: {
        portfolios: portfolios.length,
        publishedPortfolios: portfolios.filter((p) => p.published).length,
        aiProjects: aiProjectsCount,
        payments: payments.length,
      },
      portfolios: portfolios.map((p) => p.toAdminJSON(user)),
      payments: payments.map((pay) => serializeAdminPayment(pay, user)),
    },
  });
});

const updateAdminUserSchema = z.object({
  role: z.enum(['USER', 'ADMIN']).optional(),
  accountStatus: z.enum(['active', 'suspended']).optional(),
  suspendedReason: z.string().trim().max(300).optional(),
  planAction: z.enum(['grant_premium', 'revoke_premium']).optional(),
  planInterval: z.enum(['intro', 'monthly', 'yearly']).optional(),
  planDays: z.number().int().min(1).max(3650).optional(),
});

/**
 * PATCH /api/admin/users/:id — Role, account status, and membership management
 * with self-lockout protection and audit logging.
 */
export const updateAdminUser = asyncHandler(async (req, res) => {
  if (!ID_PATTERN.test(String(req.params.id))) throw ApiError.badRequest('Invalid user id.');
  const body = updateAdminUserSchema.parse(req.body || {});

  const target = await User.findById(req.params.id).select('+tokenVersion');
  if (!target) throw ApiError.notFound('User not found.');

  const isSelf = target._id.toString() === req.user._id.toString();

  if (body.role && body.role !== target.role) {
    if (isSelf && body.role !== 'ADMIN') {
      throw ApiError.badRequest('You cannot remove your own ADMIN role.');
    }
    if (target.role === 'ADMIN' && body.role === 'USER') {
      const otherAdmins = await User.countDocuments({
        _id: { $ne: target._id },
        role: 'ADMIN',
        accountStatus: 'active',
      });
      if (otherAdmins === 0) {
        throw ApiError.badRequest('Cannot demote the last active administrator account.');
      }
      target.tokenVersion = (target.tokenVersion ?? 0) + 1;
    }
    const previousRole = target.role;
    target.role = body.role;
    await recordAdminAudit(req, {
      action: 'USER_ROLE_UPDATED',
      targetType: 'user',
      targetId: target._id.toString(),
      summary: `Changed ${target.email} role from ${previousRole} to ${body.role}.`,
      metadata: { email: target.email, previousRole, nextRole: body.role },
    });
  }

  if (body.accountStatus && body.accountStatus !== target.accountStatus) {
    if (isSelf && body.accountStatus === 'suspended') {
      throw ApiError.badRequest('You cannot suspend your own administrator account.');
    }
    if (target.role === 'ADMIN' && body.accountStatus === 'suspended') {
      const otherAdmins = await User.countDocuments({
        _id: { $ne: target._id },
        role: 'ADMIN',
        accountStatus: 'active',
      });
      if (otherAdmins === 0) {
        throw ApiError.badRequest('Cannot suspend the last active administrator account.');
      }
    }
    target.accountStatus = body.accountStatus;
    target.suspendedReason =
      body.accountStatus === 'suspended'
        ? body.suspendedReason || 'Suspended by platform administrator.'
        : '';
    if (body.accountStatus === 'suspended') {
      target.tokenVersion = (target.tokenVersion ?? 0) + 1;
    }
    await recordAdminAudit(req, {
      action: 'USER_STATUS_UPDATED',
      targetType: 'user',
      targetId: target._id.toString(),
      summary: `${body.accountStatus === 'suspended' ? 'Suspended' : 'Reactivated'} account ${target.email}.`,
      metadata: {
        email: target.email,
        accountStatus: body.accountStatus,
        reason: target.suspendedReason,
      },
    });
  } else if (body.suspendedReason !== undefined && target.accountStatus === 'suspended') {
    target.suspendedReason = body.suspendedReason;
  }

  await target.save();

  if (body.planAction === 'grant_premium') {
    const interval = body.planInterval || 'monthly';
    await activatePremium(target, {
      interval,
      days: body.planDays || (interval === 'yearly' ? 365 : interval === 'intro' ? 10 : 30),
      source: 'grant',
      autoRenew: false,
      subscriptionStatus: 'active',
    });
    await recordAdminAudit(req, {
      action: 'USER_PLAN_UPDATED',
      targetType: 'subscription',
      targetId: target._id.toString(),
      summary: `Granted complimentary Premium (${interval}) to ${target.email}.`,
      metadata: { email: target.email, planAction: 'grant_premium', interval },
    });
  } else if (body.planAction === 'revoke_premium') {
    target.plan = 'free';
    target.premiumUntil = new Date();
    target.subscriptionPlan = 'free';
    target.subscriptionStatus = 'expired';
    target.autoRenew = false;
    target.cancelAtPeriodEnd = false;
    target.nextBillingAt = null;
    await target.save();
    await recordAdminAudit(req, {
      action: 'USER_PLAN_UPDATED',
      targetType: 'subscription',
      targetId: target._id.toString(),
      summary: `Reverted ${target.email} membership to Free plan.`,
      metadata: { email: target.email, planAction: 'revoke_premium' },
    });
  }

  res.json({
    success: true,
    data: {
      user: target.toAdminJSON(),
      entitlement: summarizeEntitlement(target),
      message: 'User account updated.',
    },
  });
});

/**
 * GET /api/admin/portfolios — Portfolio metadata directory across users.
 */
export const listAdminPortfolios = asyncHandler(async (req, res) => {
  const { q = '', status = 'all', tier = 'all', limit = '60' } = req.query;

  const query = {};
  if (status === 'published') query.published = true;
  if (status === 'draft') query.published = false;
  if (tier === 'premium') query.templateId = { $in: PREMIUM_TEMPLATE_IDS };
  if (tier === 'free') query.templateId = { $in: FREE_TEMPLATE_IDS };

  const trimmed = String(q || '').trim().slice(0, 80);
  if (trimmed) {
    const rx = new RegExp(escapeRegex(trimmed), 'i');
    const matchingOwners = await User.find({ $or: [{ email: rx }, { name: rx }] })
      .select('_id')
      .limit(100)
      .lean();
    const ownerIds = matchingOwners.map((o) => o._id);

    query.$or = [
      { title: rx },
      { slug: rx },
      { 'profile.fullName': rx },
      { templateId: rx },
      ...(ownerIds.length ? [{ userId: { $in: ownerIds } }] : []),
    ];
  }

  const limitNum = Math.min(120, Math.max(1, Number.parseInt(String(limit), 10) || 60));
  const [portfolios, totalAll, publishedAll] = await Promise.all([
    Portfolio.find(query).sort({ updatedAt: -1 }).limit(limitNum),
    Portfolio.countDocuments({}),
    Portfolio.countDocuments({ published: true }),
  ]);

  const ownerIds = [...new Set(portfolios.map((p) => p.userId?.toString()).filter(Boolean))];
  const owners = ownerIds.length
    ? await User.find({ _id: { $in: ownerIds } }).select('name email plan').lean()
    : [];
  const ownerMap = new Map(owners.map((o) => [o._id.toString(), o]));

  res.json({
    success: true,
    data: {
      portfolios: portfolios.map((p) => p.toAdminJSON(ownerMap.get(p.userId?.toString()) || null)),
      summary: {
        total: totalAll,
        published: publishedAll,
        drafts: Math.max(0, totalAll - publishedAll),
      },
    },
  });
});

const moderatePortfolioSchema = z.object({
  published: z.boolean(),
  reason: z.string().trim().max(300).optional(),
});

/**
 * PATCH /api/admin/portfolios/:id — Administrative publish moderation
 * (allows unpublishing policy-violating public links; never publishes incomplete drafts without owner consent).
 */
export const moderateAdminPortfolio = asyncHandler(async (req, res) => {
  if (!ID_PATTERN.test(String(req.params.id))) throw ApiError.badRequest('Invalid portfolio id.');
  const { published, reason } = moderatePortfolioSchema.parse(req.body || {});

  const portfolio = await Portfolio.findById(req.params.id);
  if (!portfolio) throw ApiError.notFound('Portfolio not found.');

  if (published && !portfolio.published) {
    throw ApiError.badRequest(
      'Portfolios can only be published intentionally by their owner. Administrators may unpublish public portfolios for moderation.'
    );
  }

  portfolio.published = published;
  await portfolio.save();

  const owner = await User.findById(portfolio.userId).select('name email plan').lean();

  await recordAdminAudit(req, {
    action: 'PORTFOLIO_MODERATION',
    targetType: 'portfolio',
    targetId: portfolio._id.toString(),
    summary: `Unpublished portfolio "${portfolio.title}" (${portfolio.slug || 'no-slug'}).`,
    metadata: {
      slug: portfolio.slug,
      ownerEmail: owner?.email || '',
      reason: reason || 'Administrative moderation',
    },
  });

  res.json({
    success: true,
    data: {
      portfolio: portfolio.toAdminJSON(owner),
      message: 'Portfolio publishing status updated.',
    },
  });
});

/**
 * GET /api/admin/subscriptions — Free, Premium, Active, Cancelled & Expired
 * subscription directory with renewal tracking.
 */
export const listAdminSubscriptions = asyncHandler(async (req, res) => {
  const { filter = 'all', interval = 'all', q = '' } = req.query;

  const userQuery = {};
  const trimmed = String(q || '').trim().slice(0, 80);
  if (trimmed) {
    const rx = new RegExp(escapeRegex(trimmed), 'i');
    userQuery.$or = [{ name: rx }, { email: rx }];
  }

  const users = await User.find(userQuery).sort({ updatedAt: -1 }).limit(250);

  const enriched = users.map((u) => {
    const ent = summarizeEntitlement(u);
    return {
      user: u.toAdminJSON(),
      entitlement: ent,
    };
  });

  const summary = {
    totalUsers: enriched.length,
    free: 0,
    premium: 0,
    active: 0,
    cancelled: 0,
    expired: 0,
    autoRenewing: 0,
  };

  for (const row of enriched) {
    const e = row.entitlement;
    if (e.isPremium) {
      summary.premium += 1;
      if (e.cancelAtPeriodEnd || e.subscriptionStatus === 'cancelled') {
        summary.cancelled += 1;
      } else {
        summary.active += 1;
      }
      if (e.autoRenew) summary.autoRenewing += 1;
    } else {
      summary.free += 1;
      if (e.expired || e.subscriptionStatus === 'expired') {
        summary.expired += 1;
      }
    }
  }

  const filtered = enriched.filter(({ entitlement: e }) => {
    if (interval !== 'all' && e.subscriptionPlan !== interval) return false;
    if (filter === 'free') return !e.isPremium;
    if (filter === 'premium') return e.isPremium;
    if (filter === 'active') return e.isPremium && !e.cancelAtPeriodEnd && e.subscriptionStatus !== 'cancelled';
    if (filter === 'cancelled') return e.cancelAtPeriodEnd || e.subscriptionStatus === 'cancelled';
    if (filter === 'expired') return !e.isPremium && (e.expired || e.subscriptionStatus === 'expired');
    return true;
  });

  res.json({
    success: true,
    data: {
      summary,
      subscriptions: filtered,
    },
  });
});

const manageSubscriptionSchema = z.object({
  action: z.enum(['cancel_renewal', 'extend_30d', 'expire_now']),
});

/**
 * PATCH /api/admin/subscriptions/:userId — Safe subscription lifecycle controls.
 */
export const manageAdminSubscription = asyncHandler(async (req, res) => {
  if (!ID_PATTERN.test(String(req.params.userId))) throw ApiError.badRequest('Invalid user id.');
  const { action } = manageSubscriptionSchema.parse(req.body || {});

  const user = await User.findById(req.params.userId);
  if (!user) throw ApiError.notFound('User not found.');

  if (action === 'cancel_renewal') {
    user.autoRenew = false;
    user.cancelAtPeriodEnd = true;
    user.cancelledAt = new Date();
    user.subscriptionStatus = 'cancelled';
    user.nextBillingAt = null;
    await user.save();
  } else if (action === 'extend_30d') {
    await activatePremium(user, {
      interval: user.subscriptionPlan && user.subscriptionPlan !== 'free' ? user.subscriptionPlan : 'monthly',
      days: 30,
      source: user.premiumSource && user.premiumSource !== 'none' ? user.premiumSource : 'grant',
      autoRenew: Boolean(user.autoRenew),
      subscriptionStatus: 'active',
      extendExisting: true,
    });
  } else if (action === 'expire_now') {
    user.plan = 'free';
    user.premiumUntil = new Date();
    user.subscriptionStatus = 'expired';
    user.autoRenew = false;
    user.cancelAtPeriodEnd = false;
    user.nextBillingAt = null;
    await user.save();
  }

  await recordAdminAudit(req, {
    action: 'SUBSCRIPTION_UPDATED',
    targetType: 'subscription',
    targetId: user._id.toString(),
    summary: `Applied subscription action "${action}" for ${user.email}.`,
    metadata: { email: user.email, subscriptionAction: action },
  });

  res.json({
    success: true,
    data: {
      user: user.toAdminJSON(),
      entitlement: summarizeEntitlement(user),
      message: 'Subscription updated.',
    },
  });
});

/**
 * GET /api/admin/payments — Verified payment ledger & transaction statistics.
 * Never returns provider secrets, webhook secrets, or HMAC signatures.
 */
export const listAdminPayments = asyncHandler(async (req, res) => {
  const { status = 'all', interval = 'all', provider = 'all', q = '', limit = '80' } = req.query;

  const query = {};
  if (status === 'paid') {
    query.status = { $in: ['captured', 'verified'] };
  } else if (
    ['created', 'authorized', 'captured', 'verified', 'failed', 'cancelled', 'refunded'].includes(String(status))
  ) {
    query.status = status;
  }

  if (['intro', 'monthly', 'yearly'].includes(String(interval))) {
    query.interval = interval;
  }
  if (['razorpay', 'webhook', 'dev', 'grant'].includes(String(provider))) {
    query.provider = provider;
  }

  const trimmed = String(q || '').trim().slice(0, 80);
  if (trimmed) {
    const rx = new RegExp(escapeRegex(trimmed), 'i');
    const matchingUsers = await User.find({ $or: [{ email: rx }, { name: rx }] })
      .select('_id')
      .limit(100)
      .lean();
    const uids = matchingUsers.map((u) => u._id);
    query.$or = [
      { receipt: rx },
      { razorpayOrderId: rx },
      { razorpayPaymentId: rx },
      { razorpaySubscriptionId: rx },
      ...(uids.length ? [{ userId: { $in: uids } }] : []),
    ];
  }

  const limitNum = Math.min(150, Math.max(1, Number.parseInt(String(limit), 10) || 80));
  const [payments, statsAgg] = await Promise.all([
    Payment.find(query).sort({ createdAt: -1 }).limit(limitNum),
    Payment.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          amount: {
            $sum: {
              $cond: [{ $in: ['$provider', ['razorpay', 'webhook']] }, '$amount', 0],
            },
          },
          simulatedAmount: {
            $sum: {
              $cond: [{ $eq: ['$provider', 'dev'] }, '$amount', 0],
            },
          },
          simulatedCount: {
            $sum: {
              $cond: [{ $eq: ['$provider', 'dev'] }, 1, 0],
            },
          },
        },
      },
    ]),
  ]);

  const ownerIds = [...new Set(payments.map((p) => p.userId?.toString()).filter(Boolean))];
  const owners = ownerIds.length
    ? await User.find({ _id: { $in: ownerIds } }).select('name email plan').lean()
    : [];
  const ownerMap = new Map(owners.map((o) => [o._id.toString(), o]));

  let verifiedRevenueInr = 0;
  let simulatedDemoAmountInr = 0;
  let simulatedDemoCount = 0;
  let verifiedCount = 0;
  let failedCount = 0;
  let pendingCount = 0;
  let totalCount = 0;

  for (const row of statsAgg) {
    totalCount += row.count || 0;
    simulatedDemoCount += row.simulatedCount || 0;
    if (row._id === 'verified' || row._id === 'captured') {
      verifiedCount += row.count || 0;
      verifiedRevenueInr += row.amount || 0;
      simulatedDemoAmountInr += row.simulatedAmount || 0;
    } else if (row._id === 'failed') {
      failedCount += row.count || 0;
    } else if (row._id === 'created' || row._id === 'authorized') {
      pendingCount += row.count || 0;
    }
  }

  res.json({
    success: true,
    data: {
      summary: {
        totalCount,
        verifiedCount,
        failedCount,
        pendingCount,
        verifiedRevenueInr,
        simulatedDemoAmountInr,
        simulatedDemoCount,
        currency: 'INR',
      },
      payments: payments.map((p) => serializeAdminPayment(p, ownerMap.get(p.userId?.toString()) || null)),
    },
  });
});

/**
 * GET /api/admin/templates — Template catalogue with Free/Premium tiers,
 * availability toggles, and real portfolio adoption counts.
 */
export const listAdminTemplates = asyncHandler(async (_req, res) => {
  const [merged, usageAgg] = await Promise.all([
    listMergedTemplates(),
    Portfolio.aggregate([{ $group: { _id: '$templateId', count: { $sum: 1 } } }]),
  ]);

  const usageMap = new Map(usageAgg.map((r) => [r._id, r.count]));
  const templates = merged.map((t) => ({
    ...t,
    usageCount: usageMap.get(t.id) || 0,
  }));

  res.json({
    success: true,
    data: {
      summary: {
        total: templates.length,
        enabled: templates.filter((t) => t.enabled).length,
        disabled: templates.filter((t) => !t.enabled).length,
        free: templates.filter((t) => t.tier === 'free').length,
        premium: templates.filter((t) => t.tier === 'premium').length,
      },
      templates,
    },
  });
});

const updateTemplateConfigSchema = z.object({
  enabled: z.boolean().optional(),
  tierOverride: z.enum(['default', 'free', 'premium']).optional(),
  notes: z.string().trim().max(300).optional(),
});

/**
 * PATCH /api/admin/templates/:templateId — Toggle template availability or
 * Free/Premium status server-side.
 */
export const updateAdminTemplate = asyncHandler(async (req, res) => {
  const templateId = String(req.params.templateId || '').trim();
  if (!TEMPLATE_IDS.includes(templateId)) {
    throw ApiError.notFound('Template id not found in catalogue.');
  }

  const body = updateTemplateConfigSchema.parse(req.body || {});
  const entry = TEMPLATE_CATALOGUE.find((t) => t.id === templateId);

  const updateFields = { updatedBy: req.user._id };
  if (body.enabled !== undefined) updateFields.enabled = body.enabled;
  if (body.tierOverride !== undefined) updateFields.tierOverride = body.tierOverride;
  if (body.notes !== undefined) updateFields.notes = body.notes;

  const configDoc = await TemplateConfig.findOneAndUpdate(
    { templateId },
    { $set: updateFields },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );

  const effective = resolveEffectiveTemplate(entry, configDoc);

  await recordAdminAudit(req, {
    action: 'TEMPLATE_CONFIG_UPDATED',
    targetType: 'template',
    targetId: templateId,
    summary: `Updated template "${effective.name}" (${templateId}): enabled=${effective.enabled}, tier=${effective.tier}.`,
    metadata: {
      templateId,
      enabled: effective.enabled,
      tierOverride: effective.tierOverride,
      effectiveTier: effective.tier,
    },
  });

  const usageCount = await Portfolio.countDocuments({ templateId });

  res.json({
    success: true,
    data: {
      template: { ...effective, usageCount },
      message: `Template "${effective.name}" updated.`,
    },
  });
});

/**
 * GET /api/admin/ai-projects — Generated AI project records & issue queue.
 */
export const listAdminAiProjects = asyncHandler(async (req, res) => {
  const { issueStatus = 'all', q = '', limit = '60' } = req.query;

  const query = {};
  if (issueStatus === 'reported') {
    query['issueReport.reported'] = true;
  } else if (['open', 'investigating', 'resolved'].includes(String(issueStatus))) {
    query['issueReport.status'] = issueStatus;
  }

  const trimmed = String(q || '').trim().slice(0, 80);
  if (trimmed) {
    const rx = new RegExp(escapeRegex(trimmed), 'i');
    const matchingUsers = await User.find({ $or: [{ email: rx }, { name: rx }] })
      .select('_id')
      .limit(100)
      .lean();
    const uids = matchingUsers.map((u) => u._id);
    query.$or = [
      { title: rx },
      { category: rx },
      { 'issueReport.reason': rx },
      ...(uids.length ? [{ userId: { $in: uids } }] : []),
    ];
  }

  const limitNum = Math.min(100, Math.max(1, Number.parseInt(String(limit), 10) || 60));
  const [projects, totalAll, openCount, investigatingCount, resolvedCount] = await Promise.all([
    GeneratedProject.find(query).sort({ updatedAt: -1 }).limit(limitNum),
    GeneratedProject.countDocuments({}),
    GeneratedProject.countDocuments({ 'issueReport.status': 'open' }),
    GeneratedProject.countDocuments({ 'issueReport.status': 'investigating' }),
    GeneratedProject.countDocuments({ 'issueReport.status': 'resolved' }),
  ]);

  const ownerIds = [...new Set(projects.map((p) => p.userId?.toString()).filter(Boolean))];
  const owners = ownerIds.length
    ? await User.find({ _id: { $in: ownerIds } }).select('name email plan').lean()
    : [];
  const ownerMap = new Map(owners.map((o) => [o._id.toString(), o]));

  res.json({
    success: true,
    data: {
      summary: {
        total: totalAll,
        openIssues: openCount,
        investigatingIssues: investigatingCount,
        resolvedIssues: resolvedCount,
      },
      projects: projects.map((p) => p.toAdminJSON(ownerMap.get(p.userId?.toString()) || null)),
    },
  });
});

const updateAiIssueSchema = z.object({
  status: z.enum(['none', 'open', 'investigating', 'resolved']),
  adminNote: z.string().trim().max(600).optional(),
});

/**
 * PATCH /api/admin/ai-projects/:id/issue — Manage reported AI Project issues.
 */
export const updateAdminAiProjectIssue = asyncHandler(async (req, res) => {
  if (!ID_PATTERN.test(String(req.params.id))) throw ApiError.badRequest('Invalid project id.');
  const { status, adminNote } = updateAiIssueSchema.parse(req.body || {});

  const doc = await GeneratedProject.findById(req.params.id);
  if (!doc) throw ApiError.notFound('Generated project not found.');

  doc.issueReport = {
    reported: status !== 'none',
    reason: doc.issueReport?.reason || '',
    status,
    adminNote: adminNote !== undefined ? adminNote : doc.issueReport?.adminNote || '',
    reportedAt: doc.issueReport?.reportedAt || (status !== 'none' ? new Date() : null),
    resolvedAt: status === 'resolved' ? new Date() : null,
  };
  await doc.save();

  const owner = await User.findById(doc.userId).select('name email plan').lean();

  await recordAdminAudit(req, {
    action: 'AI_PROJECT_ISSUE_UPDATED',
    targetType: 'ai_project',
    targetId: doc._id.toString(),
    summary: `Updated issue status on AI project "${doc.title}" to "${status}".`,
    metadata: { status, ownerEmail: owner?.email || '' },
  });

  res.json({
    success: true,
    data: {
      project: doc.toAdminJSON(owner),
      message: 'Project issue status updated.',
    },
  });
});

/**
 * GET /api/admin/audit-logs — Administrative activity trail.
 */
export const listAdminAuditLogs = asyncHandler(async (req, res) => {
  const { targetType = 'all', q = '', limit = '60' } = req.query;
  const query = {};
  if (['user', 'portfolio', 'subscription', 'payment', 'template', 'ai_project', 'system'].includes(String(targetType))) {
    query.targetType = targetType;
  }
  const trimmed = String(q || '').trim().slice(0, 80);
  if (trimmed) {
    const rx = new RegExp(escapeRegex(trimmed), 'i');
    query.$or = [{ summary: rx }, { actorEmail: rx }, { action: rx }];
  }

  const limitNum = Math.min(150, Math.max(1, Number.parseInt(String(limit), 10) || 60));
  const logs = await AdminAuditLog.find(query).sort({ createdAt: -1 }).limit(limitNum);

  res.json({
    success: true,
    data: {
      logs: logs.map((l) => l.toAdminJSON()),
    },
  });
});

const adminProfileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  headline: z.string().trim().max(120).optional(),
  currentPassword: z.string().max(72).optional(),
  newPassword: z
    .string()
    .min(12, 'Administrator passwords must be at least 12 characters long.')
    .max(72)
    .regex(/[a-zA-Z]/, 'New password must include at least one letter.')
    .regex(/[0-9]/, 'New password must include at least one number.')
    .optional(),
});

/**
 * PATCH /api/admin/settings/profile — Updates admin profile & security credentials
 * with audit logging and session rotation.
 */
export const updateAdminSettingsProfile = asyncHandler(async (req, res) => {
  const body = adminProfileUpdateSchema.parse(req.body || {});
  const admin = await User.findById(req.user._id).select('+passwordHash +tokenVersion');
  if (!admin) throw ApiError.unauthorized();

  if (body.name !== undefined) admin.name = body.name;
  if (body.headline !== undefined) admin.headline = body.headline;

  let rotatedPassword = false;
  if (body.newPassword) {
    if (!body.currentPassword) {
      throw ApiError.badRequest('Enter your current password to set a new administrator password.');
    }
    const matches = await bcrypt.compare(body.currentPassword, admin.passwordHash);
    if (!matches) {
      throw ApiError.badRequest('Current password is incorrect.');
    }
    admin.passwordHash = await bcrypt.hash(body.newPassword, BCRYPT_ROUNDS);
    admin.tokenVersion = (admin.tokenVersion ?? 0) + 1;
    rotatedPassword = true;
  }

  await admin.save();

  if (rotatedPassword) {
    setSessionCookie(res, signSessionToken(admin));
  }

  await recordAdminAudit(req, {
    action: rotatedPassword ? 'ADMIN_PASSWORD_ROTATED' : 'ADMIN_PROFILE_UPDATED',
    targetType: 'user',
    targetId: admin._id.toString(),
    summary: rotatedPassword
      ? `Administrator ${admin.email} rotated account password and invalidated other sessions.`
      : `Administrator ${admin.email} updated profile settings.`,
    metadata: { rotatedPassword },
  });

  res.json({
    success: true,
    data: {
      user: admin.toPublicJSON(),
      message: rotatedPassword
        ? 'Administrator password updated. Other sessions have been signed out.'
        : 'Administrator profile updated.',
    },
  });
});
