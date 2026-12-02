import mongoose from 'mongoose';

const REDACTED_KEYS = new Set([
  'password',
  'passwordhash',
  'currentpassword',
  'newpassword',
  'token',
  'secret',
  'keysecret',
  'webhooksecret',
  'signature',
  'razorpaysignature',
  'authorization',
  'cookie',
]);

export const sanitizeAuditMetadata = (input) => {
  if (!input || typeof input !== 'object') return {};
  const out = {};
  for (const [key, value] of Object.entries(input)) {
    if (REDACTED_KEYS.has(String(key).toLowerCase())) continue;
    if (value === undefined) continue;
    if (value !== null && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date)) {
      out[key] = sanitizeAuditMetadata(value);
    } else {
      out[key] = value;
    }
  }
  return out;
};

const adminAuditLogSchema = new mongoose.Schema(
  {
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    actorEmail: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    actorName: { type: String, trim: true, maxlength: 120, default: '' },
    action: { type: String, required: true, trim: true, maxlength: 80, index: true },
    targetType: {
      type: String,
      enum: ['user', 'portfolio', 'subscription', 'payment', 'template', 'ai_project', 'system'],
      default: 'system',
      index: true,
    },
    targetId: { type: String, trim: true, maxlength: 120, default: '' },
    summary: { type: String, required: true, trim: true, maxlength: 400 },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    ipAddress: { type: String, trim: true, maxlength: 80, default: '' },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false }
);

adminAuditLogSchema.index({ createdAt: -1 });

adminAuditLogSchema.methods.toAdminJSON = function toAdminJSON() {
  return {
    id: this._id.toString(),
    actorId: this.actorId?.toString?.() || '',
    actorEmail: this.actorEmail,
    actorName: this.actorName || '',
    action: this.action,
    targetType: this.targetType,
    targetId: this.targetId || '',
    summary: this.summary,
    metadata: sanitizeAuditMetadata(this.metadata),
    ipAddress: this.ipAddress || '',
    createdAt: this.createdAt,
  };
};

export const AdminAuditLog = mongoose.model('AdminAuditLog', adminAuditLogSchema);
