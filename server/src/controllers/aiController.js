import { Portfolio } from '../models/Portfolio.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { analyzeRules, buildAdvancedInsights, enrichWithAi } from '../services/analyzerService.js';
import { generateContent, improveText } from '../services/aiService.js';
import { buildPortfolio } from '../services/builderService.js';
import { runAlexaCopilot } from '../services/copilotService.js';
import { AiUnavailableError, isAiEnabled, AI_ERROR_MESSAGES } from '../services/geminiService.js';
import { assertAiBudget, recordAiUsage, getAiUsageToday } from '../services/aiUsageService.js';
import { assertPremiumFeature, isPremiumUser } from '../services/subscriptionService.js';
import { findOwnedPortfolio } from './portfolioController.js';
import { hashPortfolioContent } from '../validators/portfolioInput.js';

const ADVANCED_TONES = new Set(['executive', 'storytelling']);

const aiErrorBody = (error) => {
  const code = error.code || 'AI_UNAVAILABLE';
  const message = error.message || AI_ERROR_MESSAGES.UNAVAILABLE;
  return {
    success: false,
    error: {
      code,
      message,
      aiAvailable: isAiEnabled() && !['NOT_CONFIGURED', 'INVALID_KEY'].includes(code),
      ...(error.retryAfterSeconds ? { retryAfterSeconds: error.retryAfterSeconds } : {}),
    },
  };
};

/** Turns provider failures into honest, non-leaky API responses. */
const handleAiError = (res, error) => {
  if (error instanceof AiUnavailableError) {
    const status =
      error.code === 'NOT_CONFIGURED' || error.code === 'INVALID_KEY'
        ? 503
        : error.code === 'RATE' || error.code === 'QUOTA'
          ? 429
          : 502;
    return res.status(status).json(aiErrorBody(error));
  }
  if (error.status || error.statusCode) {
    return res.status(error.status || error.statusCode).json({
      success: false,
      error: { code: error.code || 'ERROR', message: error.message },
    });
  }
  throw error;
};

export const generate = asyncHandler(async (req, res) => {
  const { kind, input, portfolioId, mode, tone } = req.body;
  const requestedTone = tone || input?.tone;

  if (mode === 'advanced' || ADVANCED_TONES.has(requestedTone)) {
    assertPremiumFeature(
      req.user,
      'Advanced AI generation',
      'Advanced AI generation and executive/storytelling tones are part of PortiAI Premium. Free accounts include basic AI writing assistance.'
    );
  }

  if (portfolioId) await findOwnedPortfolio(portfolioId, req.user._id);

  try {
    await assertAiBudget(req.user);
    const effectiveTone = ADVANCED_TONES.has(requestedTone) ? 'professional' : requestedTone;
    const { result, model } = await generateContent({
      kind,
      input: {
        ...input,
        tone: effectiveTone,
        ...(mode === 'advanced' || isPremiumUser(req.user)
          ? { notes: `${input?.notes || ''} Emphasize concrete engineering/product outcomes cleanly.`.trim().slice(0, 600) }
          : {}),
      },
    });
    await recordAiUsage(req.user);
    const usage = await getAiUsageToday(req.user);
    res.json({
      success: true,
      data: {
        kind,
        mode: mode === 'advanced' || isPremiumUser(req.user) ? 'advanced' : 'basic',
        result,
        model,
        usage,
        source: 'ai',
      },
    });
  } catch (error) {
    return handleAiError(res, error);
  }
});

/**
 * Conversational builder: turns the facts collected in the chat into structured
 * portfolio content. Facts are validated and sanitised in the service layer.
 */
export const build = asyncHandler(async (req, res) => {
  if (req.body?.mode === 'advanced' || ADVANCED_TONES.has(req.body?.facts?.tone)) {
    assertPremiumFeature(
      req.user,
      'Advanced AI portfolio builder',
      'Advanced AI builder tones require PortiAI Premium. Standard conversational building is included in Free.'
    );
  }

  try {
    await assertAiBudget(req.user);
    const normalizedFacts = {
      ...req.body.facts,
      tone: ADVANCED_TONES.has(req.body?.facts?.tone) ? 'professional' : req.body?.facts?.tone,
    };
    const { result, model } = await buildPortfolio(normalizedFacts);
    await recordAiUsage(req.user);
    const usage = await getAiUsageToday(req.user);
    res.json({ success: true, data: { result, model, usage, source: 'ai' } });
  } catch (error) {
    return handleAiError(res, error);
  }
});

export const improve = asyncHandler(async (req, res) => {
  const { kind, text, context, mode } = req.body;

  if (mode === 'advanced' || ADVANCED_TONES.has(context?.tone)) {
    assertPremiumFeature(
      req.user,
      'Advanced AI rewrite',
      'Advanced executive/storytelling AI rewrites are part of PortiAI Premium.'
    );
  }

  try {
    await assertAiBudget(req.user);
    const effectiveContext = {
      ...context,
      tone: ADVANCED_TONES.has(context?.tone) ? 'professional' : context?.tone,
    };
    const { result, model } = await improveText({ kind, text, context: effectiveContext });
    await recordAiUsage(req.user);
    const usage = await getAiUsageToday(req.user);
    res.json({ success: true, data: { kind, result, model, usage, source: 'ai' } });
  } catch (error) {
    return handleAiError(res, error);
  }
});

/**
 * Portfolio analysis.
 *
 * Free users receive the 100-point deterministic rule-based evaluation (`basic`).
 * Premium users receive Advanced Portfolio Analysis (`advanced`): skill-evidence
 * alignment metrics, recruiter readiness diagnostics, and Gemini qualitative
 * observations + before/after rewrites layered on top of the rubric.
 */
export const analyze = asyncHandler(async (req, res) => {
  const portfolioId = req.params.id || req.body?.portfolioId;
  if (!portfolioId) throw ApiError.badRequest('A portfolio id is required to run analysis.');

  const userIsPremium = isPremiumUser(req.user);
  if (req.body?.advanced === true && !userIsPremium) {
    assertPremiumFeature(
      req.user,
      'Advanced AI Portfolio Analysis',
      'Advanced AI-enriched portfolio analysis and rewrite examples require PortiAI Premium. Free accounts include the full 100-point rule-based rubric.'
    );
  }

  const portfolio = await findOwnedPortfolio(portfolioId, req.user._id);
  const force = Boolean(req.body?.force);
  const targetTier = userIsPremium ? 'advanced' : 'basic';
  const useAi = userIsPremium && req.body?.useAi !== false;

  const contentHash = hashPortfolioContent(portfolio);
  const existing = portfolio.analysis;
  const hasStored = existing && typeof existing.score === 'number';
  const tierMatches = (existing?.tier || 'basic') === targetTier;

  if (!force && hasStored && existing.contentHash === contentHash && tierMatches) {
    return res.json({
      success: true,
      data: {
        analysis: existing,
        tier: targetTier,
        cached: true,
        aiAvailable: isAiEnabled(),
        usage: await getAiUsageToday(req.user),
      },
    });
  }

  const ruleResult = analyzeRules(portfolio);
  const advancedInsights = userIsPremium ? buildAdvancedInsights(portfolio, ruleResult) : null;
  let analysis = {
    ...ruleResult,
    tier: targetTier,
    advancedInsights,
    contentHash,
    generatedAt: new Date(),
  };
  let aiNotice = null;

  if (!userIsPremium) {
    aiNotice =
      'Basic rule-based rubric analysis completed. Upgrade to PortiAI Premium to unlock AI line-by-line rewrites, skill-evidence alignment, and recruiter readiness diagnostics.';
  } else if (useAi && isAiEnabled()) {
    try {
      await assertAiBudget(req.user);
      const enriched = await enrichWithAi(portfolio, ruleResult);
      if (enriched.ok) {
        analysis = {
          ...enriched.result,
          tier: 'advanced',
          advancedInsights,
          contentHash,
          generatedAt: new Date(),
        };
        await recordAiUsage(req.user);
      } else {
        aiNotice = enriched.reason;
      }
    } catch (error) {
      aiNotice =
        error instanceof AiUnavailableError || error.code === 'AI_DAILY_CAP_REACHED'
          ? `${error.message} The deterministic checks and advanced metrics below are still accurate.`
          : 'AI feedback was unavailable, so rule-based results and advanced metrics are shown.';
    }
  } else if (useAi && !isAiEnabled()) {
    aiNotice =
      'AI feedback is not configured on this server. Results below include the rule-based rubric and deterministic advanced metrics.';
  }

  portfolio.analysis = { ...analysis, aiNotice: aiNotice || analysis.aiNotice };
  await portfolio.save();

  res.json({
    success: true,
    data: {
      analysis: portfolio.analysis,
      tier: targetTier,
      cached: false,
      aiUsed: analysis.source === 'hybrid',
      aiAvailable: isAiEnabled(),
      notice: portfolio.analysis.aiNotice,
      usage: await getAiUsageToday(req.user),
    },
  });
});

export const aiStatus = asyncHandler(async (req, res) => {
  const usage = await getAiUsageToday(req.user);
  res.json({
    success: true,
    data: {
      configured: isAiEnabled(),
      usage,
      tier: isPremiumUser(req.user) ? 'premium' : 'free',
    },
  });
});

export const status = aiStatus;

/**
 * POST /api/ai/copilot — Alexa (PortiAI Global Personal AI Assistant).
 * Supports English, Hindi, and Hinglish, context-aware & general chat modes,
 * guided Q&A, and field writing actions across the entire platform.
 */
export const copilot = asyncHandler(async (req, res) => {
  let ownedPortfolio = null;
  if (req.body?.portfolioId) {
    if (!req.user) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Sign in to access this portfolio.');
    }
    ownedPortfolio = await findOwnedPortfolio(req.body.portfolioId, req.user._id);
  }

  // Enrich pageContext strictly from the signed-in user's own data (never another user's)
  const enrichedPayload = {
    ...req.body,
    pageContext: { ...(req.body?.pageContext || {}) },
    context: { ...(req.body?.context || {}) },
  };

  if (req.user) {
    const userPortfolios = await Portfolio.find({ userId: req.user._id })
      .select('published templateId slug analysis.score analysis.improvements profile.fullName profile.title skills')
      .sort({ updatedAt: -1 })
      .limit(20)
      .lean();

    if (enrichedPayload.pageContext.portfolioCount == null) {
      enrichedPayload.pageContext.portfolioCount = userPortfolios.length;
      enrichedPayload.pageContext.publishedCount = userPortfolios.filter((p) => p.published).length;
      enrichedPayload.pageContext.draftCount = userPortfolios.filter((p) => !p.published).length;
    }

    const active = ownedPortfolio ? ownedPortfolio.toObject() : userPortfolios[0] || null;
    if (active) {
      if (enrichedPayload.pageContext.currentPublished == null) {
        enrichedPayload.pageContext.currentPublished = Boolean(active.published);
      }
      if (enrichedPayload.pageContext.analyzerScore == null && active.analysis?.score != null) {
        enrichedPayload.pageContext.analyzerScore = active.analysis.score;
      }
      if (!enrichedPayload.pageContext.analyzerFindings?.length && Array.isArray(active.analysis?.improvements)) {
        enrichedPayload.pageContext.analyzerFindings = active.analysis.improvements
          .slice(0, 5)
          .map((item) => (typeof item === 'string' ? item : item?.message || item?.title || ''))
          .filter(Boolean);
      }
      if (!enrichedPayload.context.fullName && active.profile?.fullName) {
        enrichedPayload.context.fullName = active.profile.fullName;
      }
      if (!enrichedPayload.context.title && active.profile?.title) {
        enrichedPayload.context.title = active.profile.title;
      }
    }
  }

  try {
    if (req.user && isAiEnabled()) {
      await assertAiBudget(req.user);
    }

    const result = await runAlexaCopilot(enrichedPayload);
    if (req.user && result.source === 'ai') {
      await recordAiUsage(req.user);
    }
    const usage = req.user ? await getAiUsageToday(req.user) : null;

    res.json({
      success: true,
      data: {
        ...result,
        usage,
      },
    });
  } catch (error) {
    return handleAiError(res, error);
  }
});
