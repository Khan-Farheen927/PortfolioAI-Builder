import { Portfolio } from '../models/Portfolio.js';
import { BlogPost } from '../models/BlogPost.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { generatePortfolioPdfBuffer, buildPortfolioPdfFilename } from '../services/pdfService.js';
import { listTemplateOverridesPublic } from '../services/templateConfigService.js';
import { env } from '../config/env.js';

const findActivePublishedPortfolio = async (rawSlug) => {
  const slug = String(rawSlug || '').toLowerCase().trim();
  if (!/^[a-z0-9-]{3,72}$/.test(slug)) throw ApiError.notFound('Portfolio not found.');

  const portfolio = await Portfolio.findOne({ slug, published: true });
  if (!portfolio) throw ApiError.notFound('This portfolio does not exist or is not published.');

  const owner = await User.findById(portfolio.userId).select('accountStatus').lean();
  if (!owner || owner.accountStatus === 'suspended') {
    throw ApiError.notFound('This portfolio does not exist or is not published.');
  }

  return portfolio;
};

/**
 * Public template availability / tier overrides configured by administrators.
 */
export const getPublicTemplateConfig = asyncHandler(async (_req, res) => {
  const overrides = await listTemplateOverridesPublic();
  res.json({ success: true, data: { overrides } });
});

/**
 * Public portfolio endpoint. Only published portfolios of active accounts are
 * ever returned; drafts and hidden sections are stripped server-side.
 * Records real public page views (date-bucketed) for owner analytics.
 */
export const getPublicPortfolio = asyncHandler(async (req, res) => {
  const portfolio = await findActivePublishedPortfolio(req.params.slug);

  if (req.query?.track !== 'false') {
    const today = new Date().toISOString().slice(0, 10);
    const daily = Array.isArray(portfolio.dailyViews) ? [...portfolio.dailyViews] : [];
    const existingIdx = daily.findIndex((entry) => entry?.date === today);
    if (existingIdx >= 0) {
      daily[existingIdx] = {
        date: today,
        count: (daily[existingIdx].count || 0) + 1,
      };
    } else {
      daily.push({ date: today, count: 1 });
    }
    const trimmedDaily = daily.slice(-90);

    await Portfolio.updateOne(
      { _id: portfolio._id },
      {
        $inc: { viewCount: 1 },
        $set: { lastViewedAt: new Date(), dailyViews: trimmedDaily },
      }
    ).catch(() => {});
  }

  res.json({ success: true, data: { portfolio: portfolio.toPublicJSON() } });
});

/** Public PDF download for published portfolios (uses privacy-filtered public payload). */
export const downloadPublicPortfolioPdf = asyncHandler(async (req, res) => {
  const portfolio = await findActivePublishedPortfolio(req.params.slug);
  const sanitizedPublicPortfolio = portfolio.toPublicJSON();

  const publicOrigin = env.clientUrls?.[0] || `${req.protocol}://${req.get('host')}`;
  const pdfBuffer = await generatePortfolioPdfBuffer(sanitizedPublicPortfolio, { publicOrigin });
  const filename = buildPortfolioPdfFilename(sanitizedPublicPortfolio);

  res.set('Content-Type', 'application/pdf');
  res.set('Content-Disposition', `attachment; filename="${filename}"`);
  res.set('Content-Length', String(pdfBuffer.length));
  res.set('Cache-Control', 'no-store');
  res.send(pdfBuffer);
});

/** Published posts for a published portfolio. */
export const listPublicPosts = asyncHandler(async (req, res) => {
  const portfolio = await findActivePublishedPortfolio(req.params.slug);
  if (!portfolio.blog?.enabled) throw ApiError.notFound('This portfolio does not have a blog.');

  const posts = await BlogPost.find({ portfolioId: portfolio._id, published: true }).sort({
    publishedAt: -1,
    createdAt: -1,
  });

  res.json({
    success: true,
    data: {
      blog: {
        title: portfolio.blog?.title || `${portfolio.profile?.fullName || 'Portfolio'} — Blog`,
        intro: portfolio.blog?.intro || '',
      },
      posts: posts.map((post) => {
        const json = post.toPublicJSON();
        return {
          title: json.title,
          slug: json.slug,
          excerpt: json.excerpt,
          coverUrl: json.coverUrl,
          gallery: json.gallery || [],
          tags: json.tags,
          publishedAt: json.publishedAt,
        };
      }),
    },
  });
});

/** One published post. Draft posts are never exposed publicly. */
export const getPublicPost = asyncHandler(async (req, res) => {
  const postSlug = String(req.params.postSlug || '').toLowerCase().trim();
  if (!/^[a-z0-9-]{1,90}$/.test(postSlug)) {
    throw ApiError.notFound('Post not found.');
  }

  const portfolio = await findActivePublishedPortfolio(req.params.slug);
  if (!portfolio.blog?.enabled) throw ApiError.notFound('Post not found.');

  const post = await BlogPost.findOne({ portfolioId: portfolio._id, slug: postSlug, published: true });
  if (!post) throw ApiError.notFound('Post not found.');

  res.json({
    success: true,
    data: {
      post: post.toPublicJSON(),
      portfolio: {
        slug: portfolio.slug,
        ownerName: portfolio.profile?.fullName || '',
        templateId: portfolio.templateId,
        blogTitle: portfolio.blog?.title || '',
        socialLinks: portfolio.socialLinks,
      },
    },
  });
});
