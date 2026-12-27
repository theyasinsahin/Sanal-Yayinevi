import mongoose from 'mongoose';

// One row per billed request. Holds no text and no person.
const schema = new mongoose.Schema({
  feature: { type: String, required: true },
  model: { type: String, required: true },
  promptVersion: { type: String, required: true },
  inputTokens: { type: Number, required: true, min: 0 },
  outputTokens: { type: Number, required: true, min: 0 },
  costUsd: { type: Number, required: true, min: 0 },
  // True when the answer never arrived: the most the request can have cost is counted.
  estimated: { type: Boolean, default: false },
  jobId: { type: mongoose.Schema.Types.ObjectId, ref: 'AiJob' },
}, { timestamps: { createdAt: true, updatedAt: false } });
schema.index({ createdAt: 1 });
schema.index({ jobId: 1 });
export default mongoose.model('AiUsage', schema);
