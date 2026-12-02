import { AdminAuditLog, sanitizeAuditMetadata } from '../models/AdminAuditLog.js';

/**
 * Records an administrative security or platform management event.
 * Never throws so non-fatal logging hiccups cannot corrupt completed mutations,
 * while stripping any sensitive keys defensively.
 */
export const recordAdminAudit = async (
  reqOrActor,
  { action, targetType = 'system', targetId = '', summary = '', metadata = {} }
) => {
  try {
    const actor = reqOrActor?.user || reqOrActor;
    if (!actor?._id) return null;
    const forwarded = String(reqOrActor?.get?.('x-forwarded-for') || '')
      .split(',')[0]
      .trim();
    const ipAddress = (forwarded || reqOrActor?.ip || '').slice(0, 80);

    return await AdminAuditLog.create({
      actorId: actor._id,
      actorEmail: actor.email || 'unknown@portiai.local',
      actorName: actor.name || '',
      action,
      targetType,
      targetId: String(targetId || '').slice(0, 120),
      summary: String(summary || action).slice(0, 400),
      metadata: sanitizeAuditMetadata(metadata),
      ipAddress,
    });
  } catch (err) {
    console.warn('[audit] failed to record admin audit log:', err?.message || err);
    return null;
  }
};
