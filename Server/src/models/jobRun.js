import mongoose from 'mongoose';

// One run of a scheduled job for one time slot (services/scheduler.js).
const schema = new mongoose.Schema({
  name: { type: String, required: true },
  key: { type: String, required: true },
  state: { type: String, enum: ['RUNNING', 'DONE', 'FAILED'], required: true },
  leaseId: String,
  leaseUntil: Date,
  attempts: { type: Number, default: 0 },
  finishedAt: Date,
}, { timestamps: true });
schema.index({ name: 1, key: 1 }, { unique: true });
schema.index({ createdAt: 1 }, { expireAfterSeconds: 400 * 86400 });
export default mongoose.model('JobRun', schema);
