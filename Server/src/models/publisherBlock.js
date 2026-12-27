import mongoose from 'mongoose';

// An author who does not want offers from one publisher. The publisher is not told.
const schema = new mongoose.Schema({
  authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  publisherId: { type: mongoose.Schema.Types.ObjectId, ref: 'Publisher', required: true },
}, { timestamps: { createdAt: true, updatedAt: false } });
schema.index({ authorId: 1, publisherId: 1 }, { unique: true });
export default mongoose.model('PublisherBlock', schema);
