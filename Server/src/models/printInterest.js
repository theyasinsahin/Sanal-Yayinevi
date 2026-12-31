import mongoose from 'mongoose';

// "Basılmasını istiyorum": a reader would buy this book if it were printed. Free, and never a purchase promise.
const reference = model => ({ type: mongoose.Schema.Types.ObjectId, ref: model, required: true });
const PrintInterestSchema = new mongoose.Schema({ bookId: reference('Book'), userId: reference('User') }, { timestamps: true, strict: 'throw' });
PrintInterestSchema.index({ bookId: 1, userId: 1 }, { unique: true });

export default mongoose.model('PrintInterest', PrintInterestSchema);
