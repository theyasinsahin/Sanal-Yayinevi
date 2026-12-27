import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;
const schema = new mongoose.Schema({
  eventId: { type: ObjectId, ref: 'SessionEvent', required: true },
  userId: { type: ObjectId, ref: 'User', required: true },
}, { timestamps: { createdAt: true, updatedAt: false } });
schema.index({ eventId: 1, userId: 1 }, { unique: true });
schema.index({ userId: 1 });
export default mongoose.model('SessionEventReminder', schema);
