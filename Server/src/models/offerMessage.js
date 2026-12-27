import mongoose from 'mongoose';

// Correspondence of one request or offer. Kept apart from ordinary messages: a publisher is several people, and the talk ends with its parent.
const schema = new mongoose.Schema({
  parentType: { type: String, enum: ['REQUEST', 'OFFER'], required: true },
  parentId: { type: mongoose.Schema.Types.ObjectId, required: true },
  side: { type: String, enum: ['AUTHOR', 'PUBLISHER'], required: true },
  senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  text: { type: String, required: true, maxlength: 4000 },
}, { timestamps: { createdAt: true, updatedAt: false } });
schema.index({ parentId: 1, createdAt: 1 });
schema.index({ senderId: 1 });
export default mongoose.model('OfferMessage', schema);
