import mongoose from 'mongoose';

/**
 * AI Project Builder saved project specifications (Premium feature).
 *
 * Stores structured project specifications, feature lists, technical
 * architecture notes, documentation blueprints, links and screenshots so
 * users can refine them and attach them to any of their portfolios.
 *
 * Preserved across subscription cancellations/expirations so user work is
 * never lost.
 */
const generatedProjectSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    idea: { type: String, trim: true, maxlength: 400, default: '' },
    promptDescription: { type: String, trim: true, maxlength: 2000, default: '' },
    category: { type: String, trim: true, maxlength: 100, default: 'Full-Stack Web App' },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    alternativeTitles: { type: [String], default: [] },
    tagline: { type: String, trim: true, maxlength: 240, default: '' },
    description: { type: String, trim: true, maxlength: 2500, default: '' },
    technologies: { type: [String], default: [] },
    features: { type: [String], default: [] },
    technicalDetails: { type: String, trim: true, maxlength: 4000, default: '' },
    documentation: { type: String, trim: true, maxlength: 10000, default: '' },
    contributions: { type: String, trim: true, maxlength: 1500, default: '' },
    githubUrl: { type: String, trim: true, maxlength: 2048, default: '' },
    projectUrl: { type: String, trim: true, maxlength: 2048, default: '' },
    coverUrl: { type: String, trim: true, maxlength: 2048, default: '' },
    screenshots: { type: [String], default: [] },
    source: { type: String, enum: ['ai', 'blueprint'], default: 'ai' },
    model: { type: String, trim: true, maxlength: 120, default: '' },
    addedToPortfolios: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Portfolio' }],
      default: [],
    },
    issueReport: {
      reported: { type: Boolean, default: false, index: true },
      reason: { type: String, trim: true, maxlength: 600, default: '' },
      status: {
        type: String,
        enum: ['none', 'open', 'investigating', 'resolved'],
        default: 'none',
        index: true,
      },
      adminNote: { type: String, trim: true, maxlength: 600, default: '' },
      reportedAt: { type: Date, default: null },
      resolvedAt: { type: Date, default: null },
    },
  },
  { timestamps: true, versionKey: false }
);

generatedProjectSchema.index({ userId: 1, updatedAt: -1 });

generatedProjectSchema.methods.toOwnerJSON = function toOwnerJSON() {
  const obj = this.toObject({ version: false });
  return {
    id: this._id.toString(),
    idea: obj.idea || '',
    promptDescription: obj.promptDescription || '',
    category: obj.category || 'Full-Stack Web App',
    title: obj.title,
    alternativeTitles: obj.alternativeTitles || [],
    tagline: obj.tagline || '',
    description: obj.description || '',
    technologies: obj.technologies || [],
    features: obj.features || [],
    technicalDetails: obj.technicalDetails || '',
    documentation: obj.documentation || '',
    contributions: obj.contributions || '',
    githubUrl: obj.githubUrl || '',
    projectUrl: obj.projectUrl || '',
    coverUrl: obj.coverUrl || obj.screenshots?.[0] || '',
    screenshots: obj.screenshots || [],
    source: obj.source || 'ai',
    model: obj.model || '',
    addedToPortfolios: (obj.addedToPortfolios || []).map((id) => id.toString()),
    issueReport: {
      reported: Boolean(obj.issueReport?.reported),
      reason: obj.issueReport?.reason || '',
      status: obj.issueReport?.status || 'none',
      adminNote: obj.issueReport?.adminNote || '',
      reportedAt: obj.issueReport?.reportedAt || null,
      resolvedAt: obj.issueReport?.resolvedAt || null,
    },
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
};

generatedProjectSchema.methods.toAdminJSON = function toAdminJSON(owner = null) {
  const obj = this.toObject({ version: false });
  return {
    id: this._id.toString(),
    userId: obj.userId?.toString?.() || '',
    owner: owner
      ? {
          id: owner._id?.toString?.() || owner.id || '',
          name: owner.name || '',
          email: owner.email || '',
          plan: owner.plan || 'free',
        }
      : null,
    title: obj.title,
    tagline: obj.tagline || '',
    category: obj.category || 'Full-Stack Web App',
    technologies: (obj.technologies || []).slice(0, 12),
    source: obj.source || 'ai',
    model: obj.model || '',
    portfolioCount: (obj.addedToPortfolios || []).length,
    issueReport: {
      reported: Boolean(obj.issueReport?.reported),
      reason: obj.issueReport?.reason || '',
      status: obj.issueReport?.status || 'none',
      adminNote: obj.issueReport?.adminNote || '',
      reportedAt: obj.issueReport?.reportedAt || null,
      resolvedAt: obj.issueReport?.resolvedAt || null,
    },
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
};

export const GeneratedProject = mongoose.model('GeneratedProject', generatedProjectSchema);
