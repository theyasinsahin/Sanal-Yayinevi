import mongoose from 'mongoose';

// A name someone gave up stays theirs for 30 days (Ş12): nobody else can take it, the previous owner can
// take it back. MongoDB removes expired holds; lookups also ignore expired ones before the TTL monitor runs.
const UsernameHoldSchema = new mongoose.Schema({
  usernameKey: { type: String, required: true, unique: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  expiresAt: { type: Date, required: true },
}, { timestamps: true });

UsernameHoldSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model('UsernameHold', UsernameHoldSchema);
