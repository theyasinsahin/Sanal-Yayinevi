import mongoose from 'mongoose';

const reference = model => ({ type: mongoose.Schema.Types.ObjectId, ref: model, required: true });
const RoadmapVoteSchema = new mongoose.Schema({ itemId: reference('RoadmapItem'), userId: reference('User') }, { timestamps: true, strict: 'throw' });
RoadmapVoteSchema.index({ itemId: 1, userId: 1 }, { unique: true });
RoadmapVoteSchema.index({ userId: 1 });

export default mongoose.model('RoadmapVote', RoadmapVoteSchema);
