import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { isPremiumUser } from './subscriptionService.js';

/**
 * Daily AI request counter per user, stored in MongoDB.
 *
 * Free users get `AI_FREE_DAILY_REQUEST_CAP` requests/day for basic generation,
 * while Premium users get the full `AI_DAILY_REQUEST_CAP` allowance.
 */
const usageSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    day: { type: String, required: true }, // YYYY-MM-DD (UTC)
    count: { type: Number, default: 0 },
  },
  { timestamps: true, versionKey: false }
);
usageSchema.index({ userId: 1, day: 1 }, { unique: true });

const AiUsage = mongoose.models.AiUsage || mongoose.model('AiUsage', usageSchema);

const today = () => new Date().toISOString().slice(0, 10);

const resolveUserId = (userOrId) =>
  userOrId && typeof userOrId === 'object' && userOrId._id ? userOrId._id : userOrId;

const resolveDailyLimit = (userOrId) => {
  if (userOrId && typeof userOrId === 'object' && 'plan' in userOrId) {
    return isPremiumUser(userOrId) ? env.gemini.dailyRequestCap : env.gemini.freeDailyRequestCap;
  }
  return env.gemini.dailyRequestCap;
};

export const getAiUsageToday = async (userOrId) => {
  const userId = resolveUserId(userOrId);
  const limit = resolveDailyLimit(userOrId);
  const record = await AiUsage.findOne({ userId, day: today() }).lean();
  const used = record?.count || 0;
  return {
    used,
    limit,
    remaining: Math.max(0, limit - used),
    tier:
      userOrId && typeof userOrId === 'object' && isPremiumUser(userOrId)
        ? 'premium'
        : 'free',
  };
};

export const assertAiBudget = async (userOrId) => {
  const usage = await getAiUsageToday(userOrId);
  if (usage.used >= usage.limit) {
    const upgradeHint =
      usage.tier === 'free'
        ? ' Upgrade to PortiAI Premium for higher daily AI limits and advanced generation.'
        : '';
    const error = new Error(
      `Your daily AI allowance (${usage.limit} requests) is used up. It resets at midnight UTC.${upgradeHint} ` +
        'Portfolio editing, preview and publishing are unaffected.'
    );
    error.status = 429;
    error.code = 'AI_DAILY_CAP_REACHED';
    throw error;
  }
  return usage;
};

export const recordAiUsage = async (userOrId) => {
  const userId = resolveUserId(userOrId);
  await AiUsage.updateOne({ userId, day: today() }, { $inc: { count: 1 } }, { upsert: true });
};
