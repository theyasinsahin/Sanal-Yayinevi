import mongoose from 'mongoose';

// "blockerId blocked blockedId". A block is one-directional; the helpers in the service look at both directions.
const schema = new mongoose.Schema({
  blockerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  blockedId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: { createdAt: true, updatedAt: false } });
schema.index({ blockerId: 1, blockedId: 1 }, { unique: true });
// "Who has blocked this person" answers whether someone may pick or reach them.
schema.index({ blockedId: 1, blockerId: 1 });
schema.index({ blockerId: 1, createdAt: -1, _id: -1 });
export default mongoose.model('UserBlock', schema);
