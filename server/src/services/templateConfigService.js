import { TemplateConfig } from '../models/TemplateConfig.js';
import { TEMPLATE_CATALOGUE, TEMPLATE_IDS } from '../utils/portfolioDefaults.js';
import { isPremiumUser } from './subscriptionService.js';
import { ApiError } from '../utils/ApiError.js';

const CATALOGUE_BY_ID = new Map(TEMPLATE_CATALOGUE.map((t) => [t.id, t]));

export const resolveEffectiveTemplate = (catalogueEntry, configDoc = null) => {
  const defaultTier = catalogueEntry?.tier === 'free' ? 'free' : 'premium';
  const tierOverride = configDoc?.tierOverride || 'default';
  const effectiveTier = tierOverride === 'default' ? defaultTier : tierOverride;
  const enabled = configDoc ? Boolean(configDoc.enabled) : true;

  return {
    id: catalogueEntry.id,
    name: catalogueEntry.name,
    category: catalogueEntry.category || 'General',
    style: catalogueEntry.style || '',
    layout: catalogueEntry.layout || '',
    accent: catalogueEntry.accent || '#7957e8',
    font: catalogueEntry.font || 'sans',
    defaultTier,
    tierOverride,
    tier: effectiveTier,
    enabled,
    notes: configDoc?.notes || '',
    updatedAt: configDoc?.updatedAt || null,
  };
};

export const listMergedTemplates = async () => {
  const configs = await TemplateConfig.find({}).lean();
  const byId = new Map(configs.map((c) => [c.templateId, c]));
  return TEMPLATE_CATALOGUE.map((entry) => resolveEffectiveTemplate(entry, byId.get(entry.id)));
};

export const listTemplateOverridesPublic = async () => {
  const configs = await TemplateConfig.find({}).lean();
  return configs
    .filter((c) => c.enabled === false || (c.tierOverride && c.tierOverride !== 'default'))
    .map((c) => ({
      templateId: c.templateId,
      enabled: Boolean(c.enabled),
      tierOverride: c.tierOverride || 'default',
    }));
};

/**
 * Enforces both live admin availability (`enabled`) and effective tier
 * (`free` vs `premium`) on portfolio creation, switching, and duplication.
 *
 * Existing portfolios keeping their already-assigned `existingTemplateId` are
 * always allowed to save content edits so user work is never locked out.
 */
export const assertEffectiveTemplateAccess = async (user, templateId, { existingTemplateId = null } = {}) => {
  if (!templateId) return;
  if (!TEMPLATE_IDS.includes(templateId)) return;

  if (existingTemplateId && existingTemplateId === templateId) {
    return;
  }

  const entry = CATALOGUE_BY_ID.get(templateId);
  if (!entry) return;

  const configDoc = await TemplateConfig.findOne({ templateId }).lean();
  const effective = resolveEffectiveTemplate(entry, configDoc);

  if (!effective.enabled) {
    throw ApiError.forbidden(
      `"${effective.name}" is currently unavailable for new selections. Please choose another template.`
    );
  }

  if (effective.tier === 'premium' && !isPremiumUser(user)) {
    throw ApiError.premiumRequired(
      'That template is part of PortiAI Premium. Upgrade your account to unlock all Premium designs, or choose one of the Free templates.'
    );
  }
};
