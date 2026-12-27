import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;
// A planned meeting in a room. Its length is what the plan says; nobody's presence is tracked.
const schema = new mongoose.Schema({
  sessionId: { type: ObjectId, ref: 'Session', required: true },
  createdBy: { type: ObjectId, ref: 'User', required: true },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  startsAt: { type: Date, required: true },
  durationMinutes: { type: Number, required: true, min: 15, max: 480 },
  remindedAt: { type: Date, default: null },
  isCanceled: { type: Boolean, default: false },
}, { timestamps: true });
schema.index({ sessionId: 1, startsAt: 1 });
schema.index({ remindedAt: 1, startsAt: 1 });
export default mongoose.model('SessionEvent', schema);
