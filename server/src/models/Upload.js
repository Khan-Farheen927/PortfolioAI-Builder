import mongoose from 'mongoose';

/**
 * User-owned image stored in MongoDB for profile portraits, project galleries,
 * and blog media libraries.
 *
 * Binary bytes (`data`) are excluded from default queries (`select: false`) so
 * listing a user's Media Library stays fast and lightweight, while `GET /api/uploads/:id`
 * explicitly selects `+data` to serve the image publicly on portfolios and blogs.
 */
const uploadSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    mimeType: { type: String, required: true, enum: ['image/png', 'image/jpeg', 'image/webp'] },
    size: { type: Number, required: true },
    filename: { type: String, trim: true, maxlength: 140, default: 'Uploaded image' },
    alt: { type: String, trim: true, maxlength: 200, default: '' },
    caption: { type: String, trim: true, maxlength: 300, default: '' },
    category: {
      type: String,
      enum: ['general', 'profile', 'project', 'blog'],
      default: 'general',
    },
    width: { type: Number, min: 0, max: 10000, default: 0 },
    height: { type: Number, min: 0, max: 10000, default: 0 },
    data: { type: Buffer, required: true, select: false },
  },
  { timestamps: true }
);

uploadSchema.methods.toPublicJSON = function toPublicJSON() {
  const id = this._id.toString();
  const relPath = `/api/uploads/${id}`;
  return {
    id,
    path: relPath,
    url: relPath,
    mimeType: this.mimeType,
    size: this.size,
    bytes: this.size,
    filename: this.filename || 'Uploaded image',
    alt: this.alt || '',
    caption: this.caption || '',
    category: this.category || 'general',
    width: this.width || 0,
    height: this.height || 0,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

uploadSchema.index({ userId: 1, createdAt: -1 });
uploadSchema.index({ userId: 1, category: 1, createdAt: -1 });

export const Upload = mongoose.model('Upload', uploadSchema);
