import mongoose from 'mongoose';

export const SUBSCRIPTION_EVENTS = ['STARTED', 'TRIAL_STARTED', 'PAYMENT', 'PAYMENT_FAILED', 'CANCELED', 'REPLACED', 'EXPIRED', 'PROBLEM', 'NOTIFICATION', 'PRICE_CHANGED'];
// What happened, once each: eventId is unique, so a repeated notification or a second query of the same payment adds nothing.
// Never holds the provider's message or anything about the card.
const schema = new mongoose.Schema({
  eventId: { type: String, required: true, unique: true },
  subscriptionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subscription', default: null },
  type: { type: String, enum: SUBSCRIPTION_EVENTS, required: true },
  amountMinor: { type: Number, default: null },
  periodStart: { type: Date, default: null },
  periodEnd: { type: Date, default: null },
  processedAt: { type: Date, default: null },
}, { timestamps: true });
schema.index({ subscriptionId: 1, createdAt: 1 });
export default mongoose.model('SubscriptionEvent', schema);
