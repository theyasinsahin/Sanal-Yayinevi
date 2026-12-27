import mongoose from 'mongoose';

// One e-mail per subscription, kind and period, however often the job runs. Kept 13 months.
const schema = new mongoose.Schema({
  subscriptionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subscription', required: true },
  kind: { type: String, enum: ['RENEWAL', 'TRIAL_END', 'PAYMENT_FAILED', 'STUDENT_END'], required: true },
  periodEnd: { type: Date, required: true },
  sentAt: { type: Date, required: true },
});
schema.index({ subscriptionId: 1, kind: 1, periodEnd: 1 }, { unique: true });
schema.index({ sentAt: 1 }, { expireAfterSeconds: 400 * 86400 });
export default mongoose.model('SubscriptionNotice', schema);
