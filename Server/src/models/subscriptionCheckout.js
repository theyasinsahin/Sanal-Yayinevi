import mongoose from 'mongoose';
import { PLAN_CODES, PERIODS, PRICE_VARIANTS } from '../config/plans.js';

export const CHECKOUT_STATES = ['PENDING', 'COMPLETED', 'FAILED', 'MISMATCH'];
// One attempt to buy. The price is fixed here by the server; the provider's answer is compared with it.
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  plan: { type: String, enum: PLAN_CODES, required: true },
  period: { type: String, enum: PERIODS, required: true },
  variant: { type: String, enum: PRICE_VARIANTS, required: true },
  amountMinor: { type: Number, required: true, min: 1 },
  trial: { type: Boolean, required: true },
  consents: [{ _id: false, type: { type: String, required: true }, version: { type: String, required: true }, at: { type: Date, required: true } }],
  invoice: { type: { type: String }, name: String, address: String, taxId: String },
  provider: { type: String, required: true },
  token: { type: String },
  // The payment page opens once, through an address only the buyer was given.
  pageKeyHash: { type: String, required: true },
  pageContent: { type: String },
  state: { type: String, enum: CHECKOUT_STATES, default: 'PENDING' },
  // Why a paid checkout opened nothing: PLAN, AMOUNT, DUPLICATE, ACCOUNT or UNPAID. An administrator looks at these.
  problem: { type: String, default: null },
  providerSubscription: { type: String, default: null },
  reviewedAt: { type: Date, default: null },
  subscriptionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subscription', default: null },
  expiresAt: { type: Date, required: true },
  // Set only while the checkout is unfinished or failed; a finished or disputed one is kept.
  deleteAt: { type: Date },
}, { timestamps: true });
schema.index({ token: 1 }, { unique: true, partialFilterExpression: { token: { $type: 'string' } } });
schema.index({ pageKeyHash: 1 }, { unique: true });
schema.index({ userId: 1, state: 1 });
schema.index({ state: 1, createdAt: 1 });
schema.index({ deleteAt: 1 }, { expireAfterSeconds: 0 });
export default mongoose.model('SubscriptionCheckout', schema);
