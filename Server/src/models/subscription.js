import mongoose from 'mongoose';
import { PLAN_CODES, PERIODS, PRICE_VARIANTS } from '../config/plans.js';

export const SUBSCRIPTION_STATUSES = ['TRIALING', 'ACTIVE', 'PAST_DUE', 'CANCELED', 'EXPIRED'];
const schema = new mongoose.Schema({
  // Emptied when the account is deleted; the financial record itself stays. TODO(MUHASEBE): retention period.
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  plan: { type: String, enum: PLAN_CODES, required: true },
  period: { type: String, enum: PERIODS, required: true },
  priceVariant: { type: String, enum: PRICE_VARIANTS, default: 'STANDARD' },
  priceMinor: { type: Number, required: true, min: 1 },
  // Set when the price changed along the way: the period from which priceMinor counts.
  priceFrom: { type: Date, default: null },
  status: { type: String, enum: SUBSCRIPTION_STATUSES, required: true },
  // False once it can never give a right again; keeps one live record per member and package.
  open: { type: Boolean, default: true },
  currentPeriodStart: { type: Date, required: true },
  currentPeriodEnd: { type: Date, required: true },
  // Paid days brought over from an earlier package; used after the paid period ends.
  creditDays: { type: Number, default: 0, min: 0 },
  cancelAtPeriodEnd: { type: Boolean, default: false },
  canceledAt: { type: Date, default: null },
  trialEndsAt: { type: Date, default: null },
  provider: { type: String, required: true },
  providerRefs: {
    subscription: { type: String, required: true },
    customer: { type: String, default: null },
    failedOrder: { type: String, default: null },
  },
  // Set while the provider has not confirmed a cancellation, so no canceled card is charged silently.
  providerCancelPending: { type: Boolean, default: false },
  providerCancelError: { type: String, default: null, maxlength: 200 },
  reconciledAt: { type: Date, default: null },
  consents: [{ _id: false, type: { type: String, required: true }, version: { type: String, required: true }, at: { type: Date, required: true } }],
  invoice: {
    type: { type: String, enum: ['INDIVIDUAL', 'COMPANY'], default: 'INDIVIDUAL' },
    name: { type: String, default: '', maxlength: 160 },
    address: { type: String, default: '', maxlength: 500 },
    taxId: { type: String, default: '', maxlength: 20 },
  },
}, { timestamps: true });
schema.index({ userId: 1, plan: 1 }, { unique: true, partialFilterExpression: { open: true, userId: { $type: 'objectId' } } });
schema.index({ status: 1, currentPeriodEnd: 1 });
schema.index({ 'providerRefs.subscription': 1 }, { unique: true });
schema.index({ providerCancelPending: 1 }, { partialFilterExpression: { providerCancelPending: true } });
export default mongoose.model('Subscription', schema);
