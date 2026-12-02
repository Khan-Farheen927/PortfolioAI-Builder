import mongoose from 'mongoose';
import { TEMPLATE_IDS } from '../utils/portfolioDefaults.js';

/**
 * Persistent administrator overrides for portfolio templates.
 *
 * Allows administrators to enable/disable template availability for new
 * portfolios and override Free/Premium tier assignments without rewriting
 * static catalogue files or breaking existing user portfolios.
 */
const templateConfigSchema = new mongoose.Schema(
  {
    templateId: {
      type: String,
      required: true,
      enum: TEMPLATE_IDS,
      trim: true,
    },
    enabled: { type: Boolean, default: true },
    tierOverride: {
      type: String,
      enum: ['default', 'free', 'premium'],
      default: 'default',
    },
    notes: { type: String, trim: true, maxlength: 300, default: '' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true, versionKey: false }
);

templateConfigSchema.index({ templateId: 1 }, { unique: true });

templateConfigSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    templateId: this.templateId,
    enabled: Boolean(this.enabled),
    tierOverride: this.tierOverride || 'default',
    updatedAt: this.updatedAt,
  };
};

export const TemplateConfig = mongoose.model('TemplateConfig', templateConfigSchema);
