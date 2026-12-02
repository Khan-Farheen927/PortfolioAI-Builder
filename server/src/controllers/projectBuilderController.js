import { z } from 'zod';
import { GeneratedProject } from '../models/GeneratedProject.js';
import { Portfolio } from '../models/Portfolio.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { isPremiumUser } from '../services/subscriptionService.js';
import { assertAiBudget, recordAiUsage, getAiUsageToday } from '../services/aiUsageService.js';
import { isAiEnabled } from '../services/geminiService.js';
import {
  generateAiProjectSpec,
  normalizeGeneratedProjectInput,
} from '../services/projectBuilderService.js';

const ID_PATTERN = /^[a-f0-9]{24}$/i;

const findOwnedGeneratedProject = async (id, userId) => {
  if (!ID_PATTERN.test(String(id))) throw ApiError.badRequest('Invalid project id.');
  const doc = await GeneratedProject.findById(id);
  if (!doc || doc.userId.toString() !== userId.toString()) {
    throw ApiError.notFound('Generated project not found.');
  }
  return doc;
};

/**
 * GET /api/ai-projects — returns saved AI Project Builder items.
 *
 * Readable even if a user's Premium plan later expires so generated projects
 * are never lost (`readOnly: true` when not currently Premium).
 */
export const listGeneratedProjects = asyncHandler(async (req, res) => {
  const projects = await GeneratedProject.find({ userId: req.user._id })
    .sort({ updatedAt: -1 })
    .limit(50);

  res.json({
    success: true,
    data: {
      projects: projects.map((p) => p.toOwnerJSON()),
      isPremium: isPremiumUser(req.user),
      readOnly: !isPremiumUser(req.user),
    },
  });
});

export const getGeneratedProject = asyncHandler(async (req, res) => {
  const doc = await findOwnedGeneratedProject(req.params.id, req.user._id);
  res.json({
    success: true,
    data: {
      project: doc.toOwnerJSON(),
      readOnly: !isPremiumUser(req.user),
    },
  });
});

const generateProjectRequestSchema = z.object({
  projectId: z.string().regex(/^[a-f0-9]{24}$/i).optional(),
  idea: z.string().trim().min(3, 'Describe your project idea in at least a few words.').max(400),
  description: z.string().trim().max(2000).optional(),
  category: z.string().trim().max(100).optional(),
  technologies: z.array(z.string().trim().max(60)).max(20).optional(),
  githubUrl: z.string().trim().max(2048).optional(),
  projectUrl: z.string().trim().max(2048).optional(),
  coverUrl: z.string().trim().max(2048).optional(),
  screenshots: z.array(z.string().trim().max(2048)).max(10).optional(),
  regenerateHint: z.string().trim().max(400).optional(),
  save: z.boolean().default(true),
});

/**
 * POST /api/ai-projects/generate — Premium-only AI Project Builder generation
 * & regeneration endpoint.
 */
export const generateProject = asyncHandler(async (req, res) => {
  const body = generateProjectRequestSchema.parse(req.body || {});

  if (isAiEnabled()) {
    await assertAiBudget(req.user);
  }

  const generated = await generateAiProjectSpec({
    idea: body.idea,
    description: body.description || '',
    category: body.category || 'Full-Stack Web App',
    technologies: body.technologies || [],
    regenerateHint: body.regenerateHint || '',
  });

  if (generated.source === 'ai') {
    await recordAiUsage(req.user);
  }

  const normalizedLinks = normalizeGeneratedProjectInput({
    githubUrl: body.githubUrl,
    projectUrl: body.projectUrl,
    coverUrl: body.coverUrl,
    screenshots: body.screenshots,
  });

  let savedDoc = null;
  if (body.save !== false) {
    if (body.projectId) {
      savedDoc = await findOwnedGeneratedProject(body.projectId, req.user._id);
      Object.assign(savedDoc, {
        idea: body.idea,
        promptDescription: body.description || '',
        category: body.category || 'Full-Stack Web App',
        ...generated,
        githubUrl: normalizedLinks.githubUrl || savedDoc.githubUrl,
        projectUrl: normalizedLinks.projectUrl || savedDoc.projectUrl,
        coverUrl: normalizedLinks.coverUrl || savedDoc.coverUrl || '',
        screenshots: normalizedLinks.screenshots.length
          ? normalizedLinks.screenshots
          : savedDoc.screenshots,
      });
      await savedDoc.save();
    } else {
      savedDoc = await GeneratedProject.create({
        userId: req.user._id,
        idea: body.idea,
        promptDescription: body.description || '',
        category: body.category || 'Full-Stack Web App',
        ...generated,
        githubUrl: normalizedLinks.githubUrl,
        projectUrl: normalizedLinks.projectUrl,
        coverUrl: normalizedLinks.coverUrl || normalizedLinks.screenshots[0] || '',
        screenshots: normalizedLinks.screenshots,
      });
    }
  }

  res.status(savedDoc && !body.projectId ? 201 : 200).json({
    success: true,
    data: {
      project: savedDoc ? savedDoc.toOwnerJSON() : { ...generated, category: body.category || 'Full-Stack Web App' },
      source: generated.source,
      usage: await getAiUsageToday(req.user),
    },
  });
});

/**
 * POST /api/ai-projects — saves a project specification in History.
 */
export const createGeneratedProject = asyncHandler(async (req, res) => {
  const input = normalizeGeneratedProjectInput(req.body || {});
  if (!input.title) {
    throw ApiError.badRequest('A project title is required.');
  }

  const doc = await GeneratedProject.create({
    userId: req.user._id,
    ...input,
    source: req.body?.source === 'blueprint' ? 'blueprint' : 'ai',
  });

  res.status(201).json({
    success: true,
    data: { project: doc.toOwnerJSON() },
  });
});

/**
 * PUT /api/ai-projects/:id — updates editable fields (title, description,
 * tech stack, features, technical details, links, screenshots, documentation).
 */
export const updateGeneratedProject = asyncHandler(async (req, res) => {
  const doc = await findOwnedGeneratedProject(req.params.id, req.user._id);
  const input = normalizeGeneratedProjectInput({
    idea: req.body?.idea ?? doc.idea,
    promptDescription: req.body?.promptDescription ?? doc.promptDescription,
    category: req.body?.category ?? doc.category,
    title: req.body?.title ?? doc.title,
    alternativeTitles: req.body?.alternativeTitles ?? doc.alternativeTitles,
    tagline: req.body?.tagline ?? doc.tagline,
    description: req.body?.description ?? doc.description,
    technologies: req.body?.technologies ?? doc.technologies,
    features: req.body?.features ?? doc.features,
    technicalDetails: req.body?.technicalDetails ?? doc.technicalDetails,
    documentation: req.body?.documentation ?? doc.documentation,
    contributions: req.body?.contributions ?? doc.contributions,
    githubUrl: req.body?.githubUrl ?? doc.githubUrl,
    projectUrl: req.body?.projectUrl ?? doc.projectUrl,
    coverUrl: req.body?.coverUrl ?? doc.coverUrl,
    screenshots: req.body?.screenshots ?? doc.screenshots,
  });

  if (!input.title) {
    throw ApiError.badRequest('Project title cannot be empty.');
  }

  Object.assign(doc, input);
  await doc.save();

  res.json({
    success: true,
    data: { project: doc.toOwnerJSON() },
  });
});

/**
 * DELETE /api/ai-projects/:id — removes a saved project from History.
 */
export const deleteGeneratedProject = asyncHandler(async (req, res) => {
  const doc = await findOwnedGeneratedProject(req.params.id, req.user._id);
  await GeneratedProject.deleteOne({ _id: doc._id });
  res.json({
    success: true,
    data: { id: doc._id.toString(), message: 'Project removed from history.' },
  });
});

const addToPortfolioSchema = z.object({
  portfolioId: z.string().regex(/^[a-f0-9]{24}$/i, 'Select a valid target portfolio.'),
});

/**
 * POST /api/ai-projects/:id/add-to-portfolio — inserts or updates the generated
 * project inside the selected portfolio's `projects` array so it immediately
 * appears in Live Preview, Published Portfolio, and PDF Download.
 */
export const addGeneratedProjectToPortfolio = asyncHandler(async (req, res) => {
  const { portfolioId } = addToPortfolioSchema.parse(req.body || {});
  const doc = await findOwnedGeneratedProject(req.params.id, req.user._id);

  const portfolio = await Portfolio.findById(portfolioId);
  if (!portfolio || portfolio.userId.toString() !== req.user._id.toString()) {
    throw ApiError.notFound('Target portfolio not found.');
  }

  const shotUrls = Array.isArray(doc.screenshots) ? doc.screenshots.filter(Boolean) : [];
  const primaryCover = doc.coverUrl || shotUrls[0] || '';
  const galleryItems = shotUrls.map((url, idx) => ({
    url,
    alt: `${doc.title} screenshot ${idx + 1}`,
    caption: '',
  }));

  const portfolioProjectEntry = {
    name: doc.title,
    category: doc.category || '',
    shortDescription: doc.tagline || '',
    description: doc.description || doc.tagline || '',
    technologies: doc.technologies || [],
    features: (doc.features || []).slice(0, 8),
    technicalDetails: doc.technicalDetails || '',
    projectUrl: doc.projectUrl || '',
    githubUrl: doc.githubUrl || '',
    contributions: doc.contributions || '',
    coverUrl: primaryCover,
    screenshots: shotUrls,
    gallery: galleryItems,
    aiGenerated: true,
  };

  const existingIndex = (portfolio.projects || []).findIndex(
    (p) => p?.name?.trim().toLowerCase() === doc.title.trim().toLowerCase()
  );

  if (existingIndex >= 0) {
    portfolio.projects[existingIndex] = portfolioProjectEntry;
  } else {
    portfolio.projects = [...(portfolio.projects || []), portfolioProjectEntry].slice(0, 20);
  }

  // Ensure the Projects section is visible on the target portfolio
  if (Array.isArray(portfolio.visibleSections)) {
    portfolio.visibleSections = portfolio.visibleSections.map((sec) =>
      sec.id === 'projects' ? { ...(sec.toObject ? sec.toObject() : sec), visible: true } : sec
    );
  }

  await portfolio.save();

  if (!doc.addedToPortfolios.some((id) => id.toString() === portfolio._id.toString())) {
    doc.addedToPortfolios.push(portfolio._id);
    await doc.save();
  }

  res.json({
    success: true,
    data: {
      project: doc.toOwnerJSON(),
      portfolio: portfolio.toOwnerJSON(),
      updatedExisting: existingIndex >= 0,
      message:
        existingIndex >= 0
          ? `"${doc.title}" was updated in "${portfolio.title}".`
          : `"${doc.title}" was added to "${portfolio.title}".`,
    },
  });
});

const reportIssueSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, 'Describe the issue in at least a few words.')
    .max(600, 'Issue description must be 600 characters or fewer.'),
});

/**
 * POST /api/ai-projects/:id/report-issue — lets the project owner flag a
 * generated specification issue for administrator review.
 */
export const reportGeneratedProjectIssue = asyncHandler(async (req, res) => {
  const { reason } = reportIssueSchema.parse(req.body || {});
  const doc = await findOwnedGeneratedProject(req.params.id, req.user._id);

  doc.issueReport = {
    reported: true,
    reason,
    status: 'open',
    adminNote: doc.issueReport?.adminNote || '',
    reportedAt: new Date(),
    resolvedAt: null,
  };
  await doc.save();

  res.json({
    success: true,
    data: {
      project: doc.toOwnerJSON(),
      message: 'Issue reported to the platform team.',
    },
  });
});

