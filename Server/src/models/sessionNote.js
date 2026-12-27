import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;
// What a meeting left behind. A note without publishedAt is a draft only the people who run the room see.
const schema = new mongoose.Schema({
  sessionId: { type: ObjectId, ref: 'Session', required: true },
  eventId: { type: ObjectId, ref: 'SessionEvent', default: null },
  authorId: { type: ObjectId, ref: 'User', required: true },
  text: { type: String, required: true, trim: true, maxlength: 5000 },
  publishedAt: { type: Date, default: null },
}, { timestamps: true });
schema.index({ sessionId: 1, createdAt: -1 });
schema.index({ authorId: 1 });
export default mongoose.model('SessionNote', schema);
