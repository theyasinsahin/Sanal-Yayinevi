import mongoose from 'mongoose';

// What Betik may build next. Administrators write it; Betik Yerlisi members vote while it is PLANNED.
export const ROADMAP_STATUSES = ['PLANNED', 'BUILDING', 'DONE', 'ARCHIVED'];
const RoadmapItemSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
  description: { type: String, default: '', trim: true, maxlength: 1000 },
  status: { type: String, enum: ROADMAP_STATUSES, default: 'PLANNED' },
}, { timestamps: true, strict: 'throw' });
RoadmapItemSchema.index({ status: 1, createdAt: -1 });

export default mongoose.model('RoadmapItem', RoadmapItemSchema);
