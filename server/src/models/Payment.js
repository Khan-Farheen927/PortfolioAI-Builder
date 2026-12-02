import mongoose from 'mongoose';

/**
 * Payment & subscription billing ledger.
 *
 * Records every Razorpay checkout order/subscription initiated, verified,
 * renewed, failed or cancelled. `razorpayPaymentId` carries a unique partial
 * index so a captured payment can never be credited twice (idempotency).
 */
const paymentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    provider: {
      type: String,
      enum: ['razorpay', 'webhook', 'dev', 'grant'],
      default: 'razorpay',
    },
    mode: {
      type: String,
      enum: ['order', 'subscription', 'webhook', 'dev'],
      default: 'order',
    },
    interval: {
      type: String,
      enum: ['intro', 'monthly', 'yearly'],
      required: true,
    },
    amount: { type: Number, required: true, min: 0 },
    amountPaise: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR', maxlength: 8 },
    status: {
      type: String,
      enum: ['created', 'authorized', 'captured', 'verified', 'failed', 'cancelled', 'refunded'],
      default: 'created',
      index: true,
    },
    receipt: { type: String, trim: true, maxlength: 80, default: '' },
    razorpayOrderId: { type: String, trim: true, default: null, index: true },
    razorpayPaymentId: { type: String, trim: true, default: null },
    razorpaySubscriptionId: { type: String, trim: true, default: null, index: true },
    razorpaySignatureVerified: { type: Boolean, default: false },
    autoRenew: { type: Boolean, default: false },
    consentAccepted: { type: Boolean, default: false },
    consentTimestamp: { type: Date, default: null },
    recurringAmount: { type: Number, default: null },
    periodStart: { type: Date, default: null },
    periodEnd: { type: Date, default: null },
    failureCode: { type: String, trim: true, maxlength: 120, default: '' },
    failureReason: { type: String, trim: true, maxlength: 500, default: '' },
    webhookEventIds: { type: [String], default: [] },
    description: { type: String, trim: true, maxlength: 240, default: '' },
  },
  { timestamps: true, versionKey: false }
);

paymentSchema.index(
  { razorpayPaymentId: 1 },
  { unique: true, partialFilterExpression: { razorpayPaymentId: { $type: 'string' } } }
);
paymentSchema.index({ userId: 1, createdAt: -1 });

paymentSchema.methods.toOwnerJSON = function toOwnerJSON() {
  const isSimulated = this.provider === 'dev';
  return {
    id: this._id.toString(),
    provider: this.provider,
    mode: this.mode,
    isSimulated,
    interval: this.interval,
    plan: this.interval,
    amount: this.amount,
    amountPaise: this.amountPaise,
    currency: this.currency,
    status: this.status,
    receipt: this.receipt,
    razorpayOrderId: this.razorpayOrderId,
    razorpayPaymentId: this.razorpayPaymentId,
    razorpaySubscriptionId: this.razorpaySubscriptionId,
    verified: Boolean(this.razorpaySignatureVerified),
    autoRenew: Boolean(this.autoRenew),
    consentAccepted: Boolean(this.consentAccepted),
    recurringAmount: this.recurringAmount,
    periodStart: this.periodStart,
    periodEnd: this.periodEnd,
    failureReason: this.failureReason || '',
    description: this.description || '',
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

/**
 * Webhook event log for idempotent Razorpay / billing webhook processing.
 */
const webhookEventSchema = new mongoose.Schema(
  {
    eventId: { type: String, required: true },
    eventType: { type: String, required: true, maxlength: 80 },
    provider: { type: String, default: 'razorpay', maxlength: 40 },
    processedAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

webhookEventSchema.index({ eventId: 1 }, { unique: true });

export const Payment = mongoose.model('Payment', paymentSchema);
export const WebhookEvent = mongoose.model('WebhookEvent', webhookEventSchema);
