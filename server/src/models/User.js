import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      trim: true,
      lowercase: true,
      maxlength: 254,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, 'Email address is not valid'],
    },
    passwordHash: {
      type: String,
      required: true,
      select: false, // never returned by default queries
    },
    /**
     * Incremented on logout. Every JWT embeds the version it was issued with,
     * so logout invalidates the existing credential server-side rather than
     * only clearing the browser cookie.
     */
    tokenVersion: { type: Number, default: 0, select: false },
    headline: { type: String, trim: true, maxlength: 120, default: '' },
    /**
     * Role-Based Access Control (RBAC).
     * Public registration strictly assigns 'USER'. 'ADMIN' can only be granted
     * via verified server-side operator tooling or authenticated ADMIN action.
     */
    role: {
      type: String,
      enum: ['USER', 'ADMIN'],
      default: 'USER',
      index: true,
    },
    accountStatus: {
      type: String,
      enum: ['active', 'suspended'],
      default: 'active',
      index: true,
    },
    suspendedReason: { type: String, trim: true, maxlength: 300, default: '' },
    lastLoginAt: { type: Date, default: null },
    /**
     * Subscription entitlement.
     *
     * Written only by the server after cryptographic Razorpay verification,
     * signed webhook callbacks, development activation (outside production),
     * or operator grant (`scripts/grant-premium.mjs`).
     */
    plan: { type: String, enum: ['free', 'premium'], default: 'free', index: true },
    premiumSince: { type: Date, default: null },
    premiumUntil: { type: Date, default: null },
    premiumSource: {
      type: String,
      enum: ['none', 'grant', 'billing', 'razorpay', 'dev'],
      default: 'none',
    },
    subscriptionPlan: {
      type: String,
      enum: ['free', 'intro', 'monthly', 'yearly'],
      default: 'free',
    },
    subscriptionStatus: {
      type: String,
      enum: ['none', 'trialing', 'active', 'cancelled', 'halted', 'expired'],
      default: 'none',
    },
    razorpaySubscriptionId: { type: String, trim: true, default: null },
    razorpayCustomerId: { type: String, trim: true, default: null },
    autoRenew: { type: Boolean, default: false },
    cancelAtPeriodEnd: { type: Boolean, default: false },
    cancelledAt: { type: Date, default: null },
    nextBillingAt: { type: Date, default: null },
    introUsed: { type: Boolean, default: false },
  },
  { timestamps: true, versionKey: false }
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index(
  { razorpaySubscriptionId: 1 },
  { sparse: true }
);

userSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    id: this._id.toString(),
    name: this.name,
    email: this.email,
    headline: this.headline || '',
    role: this.role === 'ADMIN' ? 'ADMIN' : 'USER',
    accountStatus: this.accountStatus || 'active',
    plan: this.plan || 'free',
    premiumSince: this.premiumSince || null,
    premiumUntil: this.premiumUntil || null,
    subscriptionPlan: this.subscriptionPlan || 'free',
    subscriptionStatus: this.subscriptionStatus || 'none',
    autoRenew: Boolean(this.autoRenew),
    cancelAtPeriodEnd: Boolean(this.cancelAtPeriodEnd),
    nextBillingAt: this.nextBillingAt || null,
    introUsed: Boolean(this.introUsed),
    lastLoginAt: this.lastLoginAt || null,
    createdAt: this.createdAt,
  };
};

/**
 * Safe administrative projection — never exposes passwordHash, tokenVersion,
 * session tokens, or private provider credentials.
 */
userSchema.methods.toAdminJSON = function toAdminJSON() {
  return {
    id: this._id.toString(),
    name: this.name,
    email: this.email,
    headline: this.headline || '',
    role: this.role === 'ADMIN' ? 'ADMIN' : 'USER',
    accountStatus: this.accountStatus || 'active',
    suspendedReason: this.suspendedReason || '',
    plan: this.plan || 'free',
    premiumSince: this.premiumSince || null,
    premiumUntil: this.premiumUntil || null,
    premiumSource: this.premiumSource || 'none',
    subscriptionPlan: this.subscriptionPlan || 'free',
    subscriptionStatus: this.subscriptionStatus || 'none',
    autoRenew: Boolean(this.autoRenew),
    cancelAtPeriodEnd: Boolean(this.cancelAtPeriodEnd),
    cancelledAt: this.cancelledAt || null,
    nextBillingAt: this.nextBillingAt || null,
    introUsed: Boolean(this.introUsed),
    lastLoginAt: this.lastLoginAt || null,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

export const User = mongoose.model('User', userSchema);
