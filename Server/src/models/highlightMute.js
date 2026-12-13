import mongoose from 'mongoose';

// `userId` no longer sees the underlines `mutedUserId` shares with them. The sender is not told.
const HighlightMuteSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  mutedUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

HighlightMuteSchema.index({ userId: 1, mutedUserId: 1 }, { unique: true });
HighlightMuteSchema.index({ userId: 1, createdAt: -1 });

export default mongoose.model('HighlightMute', HighlightMuteSchema);
