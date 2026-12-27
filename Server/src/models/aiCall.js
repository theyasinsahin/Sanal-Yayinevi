import mongoose from 'mongoose';

// Remembers each request by the hash of everything that was sent, so that a job which resumes after a restart
// neither pays for finished requests again nor repeats one whose answer was lost.
const schema = new mongoose.Schema({
  _id: String,
  state: { type: String, enum: ['STARTED', 'DONE', 'LOST'], default: 'STARTED' },
  output: mongoose.Schema.Types.Mixed,
  expiresAt: { type: Date, required: true },
}, { timestamps: true, minimize: false });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export default mongoose.model('AiCall', schema);
