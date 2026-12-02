import { Portfolio } from '../models/Portfolio.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { generateUniqueSlug, slugify } from '../utils/slug.js';
import { normalizePortfolioBody } from '../validators/portfolioInput.js';
import { defaultPortfolioContent, TEMPLATE_DEFAULTS, normalizeTemplateId } from '../utils/portfolioDefaults.js';
import {
  assertPortfolioSlotAccess,
  assertCustomizationAccess,
} from '../services/subscriptionService.js';
import { assertEffectiveTemplateAccess } from '../services/templateConfigService.js';
import { generatePortfolioPdfBuffer, buildPortfolioPdfFilename } from '../services/pdfService.js';
import {
  generatePortfolioWebsiteZip,
  generatePortfolioSingleHtml,
} from '../services/websiteExportService.js';
import { env } from '../config/env.js';

const ID_PATTERN = /^[a-f0-9]{24}$/i;
const RESERVED_SLUGS = new Set(['api', 'dashboard', 'login', 'register', 'templates', 'p', 'admin', 'features']);

const resolvePublicOrigin = (req) => {
  const reqOrigin = req.get?.('origin');
  if (reqOrigin && /^https?:\/\//i.test(reqOrigin)) return reqOrigin.replace(/\/+$/, '');
  if (env.clientUrls?.[0]) return env.clientUrls[0].replace(/\/+$/, '');
  return `${req.protocol}://${req.get('host')}`.replace(/\/+$/, '');
};

const formatOwnerPortfolio = (portfolio, req) => {
  const json = portfolio.toOwnerJSON();
  const publicUrlPath = `/p/${json.slug}`;
  const publicUrl = `${resolvePublicOrigin(req)}${publicUrlPath}`;
  return {
    ...json,
    publicUrlPath,
    publicUrl: json.published ? publicUrl : publicUrl,
  };
};

const slugTaken = async (slug, ignoreId) => {
  const query = { slug };
  if (ignoreId) query._id = { $ne: ignoreId };
  return Boolean(await Portfolio.exists(query));
};

/** Loads a portfolio and proves the signed-in user owns it. */
const findOwnedPortfolio = async (id, userId) => {
  if (!ID_PATTERN.test(String(id))) throw ApiError.badRequest('That portfolio id is not valid.');
  const portfolio = await Portfolio.findById(id);
  if (!portfolio) throw ApiError.notFound('Portfolio not found.');
  if (portfolio.userId.toString() !== userId.toString()) {
    // 404 rather than 403 so ids of other users' portfolios are not confirmed.
    throw ApiError.notFound('Portfolio not found.');
  }
  return portfolio;
};

export const listPortfolios = asyncHandler(async (req, res) => {
  const { search = '', status = 'all', sort = 'updated' } = req.query;

  const query = { userId: req.user._id };
  if (status === 'published') query.published = true;
  if (status === 'draft') query.published = false;
  if (search && String(search).trim()) {
    const term = String(search).trim().slice(0, 80);
    query.$or = [
      { title: { $regex: term, $options: 'i' } },
      { 'profile.fullName': { $regex: term, $options: 'i' } },
      { 'profile.title': { $regex: term, $options: 'i' } },
    ];
  }

  const sortMap = {
    updated: { updatedAt: -1 },
    created: { createdAt: -1 },
    title: { title: 1 },
    status: { published: -1, updatedAt: -1 },
  };

  const [portfolios, allUserPortfolios] = await Promise.all([
    Portfolio.find(query).sort(sortMap[sort] || sortMap.updated).limit(100),
    Portfolio.find({ userId: req.user._id })
      .select('published viewCount lastViewedAt dailyViews')
      .lean(),
  ]);

  const total = allUserPortfolios.length;
  const published = allUserPortfolios.filter((p) => p.published).length;
  const totalViews = allUserPortfolios.reduce((sum, p) => sum + (Number(p.viewCount) || 0), 0);

  // Build real 14-day view timeline strictly from recorded dailyViews buckets.
  const dailyMap = new Map();
  for (const p of allUserPortfolios) {
    for (const entry of p.dailyViews || []) {
      if (entry?.date && Number(entry.count) > 0) {
        dailyMap.set(entry.date, (dailyMap.get(entry.date) || 0) + Number(entry.count));
      }
    }
  }

  const viewsTimeline = [];
  const now = new Date();
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    const key = d.toISOString().slice(0, 10);
    viewsTimeline.push({
      date: key,
      views: dailyMap.get(key) || 0,
    });
  }

  res.json({
    success: true,
    data: {
      portfolios: portfolios.map((portfolio) => {
        const json = portfolio.toOwnerJSON();
        // The dashboard list only needs summary fields.
        return {
          id: json.id,
          title: json.title,
          slug: json.slug,
          templateId: json.templateId,
          published: json.published,
          updatedAt: json.updatedAt,
          createdAt: json.createdAt,
          publishedAt: json.publishedAt,
          fullName: json.profile?.fullName || '',
          professionalTitle: json.profile?.title || '',
          photoUrl: json.profile?.photoUrl || '',
          coverUrl:
            json.projects?.[0]?.coverUrl ||
            json.projects?.[0]?.screenshots?.[0] ||
            '',
          projectCount: json.projects?.length || 0,
          projects: (json.projects || []).slice(0, 4).map((proj) => ({
            name: proj.name || '',
            shortDescription: proj.shortDescription || '',
            description: proj.description || '',
            technologies: (proj.technologies || []).slice(0, 5),
            coverUrl: proj.coverUrl || proj.screenshots?.[0] || '',
            screenshots: (proj.screenshots || []).slice(0, 2),
            githubUrl: proj.githubUrl || '',
            projectUrl: proj.projectUrl || '',
          })),
          skillCount: json.skills?.length || 0,
          viewCount: json.viewCount || 0,
          lastViewedAt: json.lastViewedAt || null,
          hasAnalysis: Boolean(json.analysis?.score !== undefined),
          analysisScore: json.analysis?.score ?? null,
          analysisSource: json.analysis?.source ?? null,
          accent: json.theme?.accent,
        };
      }),
      stats: { total, published, drafts: total - published, totalViews },
      viewsTimeline,
    },
  });
});

export const createPortfolio = asyncHandler(async (req, res) => {
  const existingCount = await Portfolio.countDocuments({ userId: req.user._id });
  assertPortfolioSlotAccess(req.user, existingCount);

  const body = req.body || {};
  const content = defaultPortfolioContent();

  if (body.title) content.title = body.title;

  const canonicalTemplate = normalizeTemplateId(body.templateId || body.template);
  // Premium designs and live admin template availability are gated server-side.
  await assertEffectiveTemplateAccess(req.user, canonicalTemplate);
  if (canonicalTemplate) {
    content.templateId = canonicalTemplate;
    const defaults = TEMPLATE_DEFAULTS[canonicalTemplate];
    if (defaults) {
      content.theme.accent = defaults.accent;
      content.theme.font = defaults.font;
    }
  }

  if (body.theme?.accent && /^#[0-9a-fA-F]{6}$/.test(body.theme.accent)) {
    content.theme.accent = body.theme.accent.toLowerCase();
  }

  content.profile.fullName = req.user.name;
  content.profile.contactEmail = req.user.email;

  const slug = await generateUniqueSlug(
    `${req.user.name}-${Date.now().toString(36).slice(-4)}`,
    (candidate) => slugTaken(candidate)
  );

  const portfolio = await Portfolio.create({
    ...content,
    userId: req.user._id,
    slug,
    published: false,
  });

  res.status(201).json({ success: true, data: { portfolio: formatOwnerPortfolio(portfolio, req) } });
});

export const getPortfolio = asyncHandler(async (req, res) => {
  const portfolio = await findOwnedPortfolio(req.params.id, req.user._id);
  res.json({ success: true, data: { portfolio: formatOwnerPortfolio(portfolio, req) } });
});

export const updatePortfolio = asyncHandler(async (req, res) => {
  const portfolio = await findOwnedPortfolio(req.params.id, req.user._id);

  // Only content fields are accepted; userId, slug, published and analysis are
  // controlled by dedicated endpoints.
  const updates = normalizePortfolioBody(req.body || {});
  await assertEffectiveTemplateAccess(req.user, updates.templateId, {
    existingTemplateId: portfolio.templateId,
  });
  assertCustomizationAccess(req.user, updates, portfolio);
  if (Object.keys(updates).length === 0) {
    throw ApiError.badRequest('No portfolio fields were supplied.');
  }

  // Give new portfolios a meaningful title once a name exists.
  if (!updates.title && (!portfolio.title || portfolio.title === 'Untitled portfolio')) {
    const name = updates.profile?.fullName || portfolio.profile?.fullName;
    if (name) portfolio.title = `${name} — Portfolio`.slice(0, 120);
  }

  Object.assign(portfolio, updates);
  await portfolio.save();

  res.json({ success: true, data: { portfolio: formatOwnerPortfolio(portfolio, req) } });
});

/**
 * PATCH /api/portfolios/:id/template
 * Switches ONLY presentation (templateId + optional template theme defaults)
 * while strictly preserving 100% of user content, photos, projects, and blog settings.
 */
export const selectPortfolioTemplate = asyncHandler(async (req, res) => {
  const portfolio = await findOwnedPortfolio(req.params.id, req.user._id);
  const canonicalTemplate = normalizeTemplateId(req.body?.templateId);
  if (!canonicalTemplate) {
    throw ApiError.badRequest('Select a valid portfolio template.');
  }

  await assertEffectiveTemplateAccess(req.user, canonicalTemplate, {
    existingTemplateId: portfolio.templateId,
  });

  portfolio.templateId = canonicalTemplate;
  if (req.body?.applyTemplateTheme && TEMPLATE_DEFAULTS[canonicalTemplate]) {
    portfolio.theme = {
      ...(portfolio.theme?.toObject ? portfolio.theme.toObject() : portfolio.theme || {}),
      accent: TEMPLATE_DEFAULTS[canonicalTemplate].accent,
      font: TEMPLATE_DEFAULTS[canonicalTemplate].font,
    };
  }

  await portfolio.save();
  res.json({
    success: true,
    data: {
      portfolio: formatOwnerPortfolio(portfolio, req),
    },
  });
});

/**
 * PATCH /api/portfolios/:id/slug
 * Allows the portfolio owner to customize their public `/p/:slug` URL safely.
 */
export const updatePortfolioSlug = asyncHandler(async (req, res) => {
  const portfolio = await findOwnedPortfolio(req.params.id, req.user._id);
  const desired = slugify(req.body?.slug || '');
  if (!desired || desired.length < 2) {
    throw ApiError.badRequest('Enter a URL-safe slug with at least 2 letters or numbers.');
  }
  if (RESERVED_SLUGS.has(desired)) {
    throw new ApiError(409, 'SLUG_RESERVED', `"${desired}" is reserved by PortiAI. Choose another URL slug.`);
  }
  if (await slugTaken(desired, portfolio._id)) {
    throw new ApiError(409, 'SLUG_TAKEN', `The URL /p/${desired} is already taken. Try adding your role or initials.`);
  }

  portfolio.slug = desired;
  await portfolio.save();

  const formatted = formatOwnerPortfolio(portfolio, req);
  res.json({
    success: true,
    data: {
      portfolio: formatted,
      publicUrl: formatted.publicUrl,
      publicUrlPath: formatted.publicUrlPath,
    },
  });
});

export const duplicatePortfolio = asyncHandler(async (req, res) => {
  const existingCount = await Portfolio.countDocuments({ userId: req.user._id });
  assertPortfolioSlotAccess(req.user, existingCount);

  const source = await findOwnedPortfolio(req.params.id, req.user._id);
  await assertEffectiveTemplateAccess(req.user, source.templateId);
  const clone = source.toObject({ version: false });

  delete clone._id;
  delete clone.createdAt;
  delete clone.updatedAt;
  delete clone.publishedAt;
  clone.userId = req.user._id;
  clone.title = `${source.title} (copy)`.slice(0, 120);
  clone.published = false;
  clone.analysis = undefined;
  clone.slug = await generateUniqueSlug(`${source.slug || source.title}-copy`, (candidate) => slugTaken(candidate));

  const created = await Portfolio.create(clone);
  res.status(201).json({ success: true, data: { portfolio: formatOwnerPortfolio(created, req) } });
});

export const setPublishState = asyncHandler(async (req, res) => {
  const portfolio = await findOwnedPortfolio(req.params.id, req.user._id);
  const { published } = req.body || {};

  if (typeof published !== 'boolean') {
    throw ApiError.badRequest('`published` must be true or false.');
  }

  if (published) {
    const missing = [];
    if (!portfolio.profile?.fullName?.trim()) missing.push('your full name');
    if (!portfolio.profile?.bio?.trim() && !portfolio.profile?.summary?.trim()) missing.push('a professional summary or biography');
    const hasContent =
      portfolio.projects?.length || portfolio.experience?.length || portfolio.education?.length || portfolio.skills?.length;
    if (!hasContent) missing.push('at least one of skills, education, experience or projects');
    if (missing.length) {
      throw ApiError.badRequest(
        `Before publishing, add ${missing.join(', ')}. You can keep working on the draft meanwhile.`
      );
    }

    if (!portfolio.slug) {
      portfolio.slug = await generateUniqueSlug(
        portfolio.profile.fullName || portfolio.title || req.user.name,
        (candidate) => slugTaken(candidate, portfolio._id)
      );
    }
    portfolio.published = true;
    portfolio.publishedAt = new Date();
  } else {
    portfolio.published = false;
  }

  await portfolio.save();
  const formatted = formatOwnerPortfolio(portfolio, req);
  res.json({
    success: true,
    data: {
      portfolio: formatted,
      publicUrl: formatted.publicUrl,
      publicUrlPath: formatted.publicUrlPath,
    },
  });
});

export const deletePortfolio = asyncHandler(async (req, res) => {
  const portfolio = await findOwnedPortfolio(req.params.id, req.user._id);
  await Portfolio.deleteOne({ _id: portfolio._id });
  res.json({ success: true, data: { message: 'Portfolio deleted.', id: portfolio._id.toString() } });
});

export const downloadPortfolioWebsiteZip = asyncHandler(async (req, res) => {
  const portfolio = await findOwnedPortfolio(req.params.id, req.user._id);
  const { buffer, filename } = await generatePortfolioWebsiteZip(portfolio);

  res.set('Content-Type', 'application/zip');
  res.set('Content-Disposition', `attachment; filename="${filename}"`);
  res.set('Content-Length', String(buffer.length));
  res.set('Cache-Control', 'no-store');
  res.send(buffer);
});

export const downloadPortfolioHtml = asyncHandler(async (req, res) => {
  const portfolio = await findOwnedPortfolio(req.params.id, req.user._id);
  const { buffer, filename } = await generatePortfolioSingleHtml(portfolio);

  res.set('Content-Type', 'text/html; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="${filename}"`);
  res.set('Content-Length', String(buffer.length));
  res.set('Cache-Control', 'no-store');
  res.send(buffer);
});

export const downloadPortfolioPdf = asyncHandler(async (req, res) => {
  const portfolio = await findOwnedPortfolio(req.params.id, req.user._id);
  const publicOrigin = env.clientUrls?.[0] || `${req.protocol}://${req.get('host')}`;
  const pdfBuffer = await generatePortfolioPdfBuffer(portfolio, { publicOrigin });
  const filename = buildPortfolioPdfFilename(portfolio);

  res.set('Content-Type', 'application/pdf');
  res.set('Content-Disposition', `attachment; filename="${filename}"`);
  res.set('Content-Length', String(pdfBuffer.length));
  res.set('Cache-Control', 'no-store');
  res.send(pdfBuffer);
});

export const saveAnalysis = async (portfolio, analysis) => {
  portfolio.analysis = analysis;
  await portfolio.save();
  return portfolio;
};

export { findOwnedPortfolio, slugTaken };
