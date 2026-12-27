import mongoose from 'mongoose';

// A goal a member sets for themselves. It renews with every week or month until it is changed or its own end date passes.
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  period: { type: String, enum: ['WEEKLY', 'MONTHLY'], required: true },
  kind: { type: String, enum: ['MINUTES', 'BOOKS'], required: true },
  target: { type: Number, required: true, min: 1 },
  startsAt: { type: Date, required: true },
  // Last day of a personal challenge; a goal without one goes on.
  endsAt: { type: Date, default: null },
  active: { type: Boolean, default: true },
}, { timestamps: true });
schema.index({ userId: 1, period: 1, kind: 1 }, { unique: true, partialFilterExpression: { active: true } });
schema.index({ userId: 1, createdAt: -1 });
export default mongoose.model('ReadingGoal', schema);
