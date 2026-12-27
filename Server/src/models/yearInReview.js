import mongoose from 'mongoose';

// One member's reading year, free for everybody. `data` comes from their own records (services/yearInReviewService.js).
// Kept until the account is deleted: the days it was made of go after 14 months, the summary is what stays.
// TODO(KVKK): the purpose of the summary and that it is kept with the account go into the privacy text.
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  year: { type: Number, required: true },
  data: { type: mongoose.Schema.Types.Mixed, required: true },
  // The first moment that is not counted. The December edition is made again once, when the year is over.
  through: { type: Date, required: true },
  final: { type: Boolean, required: true },
  // A random address: nothing about the member can be read from it.
  imageToken: { type: String, required: true },
  computedAt: { type: Date, required: true },
});
schema.index({ userId: 1, year: 1 }, { unique: true });
schema.index({ imageToken: 1 }, { unique: true });
export default mongoose.model('YearInReview', schema);
