import mongoose from 'mongoose';

export const AI_JOB_STATES = ['PENDING', 'RUNNING', 'DONE', 'FAILED', 'BUDGET_PAUSED'];

const schema = new mongoose.Schema({
  type: { type: String, required: true },
  targetType: { type: String, required: true },
  targetId: { type: mongoose.Schema.Types.ObjectId, required: true },
  // Hash of the content the job works on. Changed content is a new job, unchanged content never is.
  inputHash: { type: String, required: true },
  state: { type: String, enum: AI_JOB_STATES, default: 'PENDING' },
  attempts: { type: Number, default: 0 },
  // A code such as RATE_LIMITED; never user text or a provider message.
  lastError: { type: String, default: '' },
  runAfter: { type: Date, default: Date.now },
  // Who runs the job and until when. A job whose lease has passed was cut off by a restart.
  leaseId: String,
  leaseUntil: Date,
}, { timestamps: true });
schema.index({ type: 1, targetId: 1, inputHash: 1 }, { unique: true });
schema.index({ state: 1, runAfter: 1 });
export default mongoose.model('AiJob', schema);
