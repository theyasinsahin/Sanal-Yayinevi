import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  name: { type: String, required: true, maxlength: 60 },
  // The name in Turkish lower case: "Şiir" and "şiir" are one collection.
  key: { type: String, required: true },
}, { timestamps: true });
schema.index({ ownerId: 1, key: 1 }, { unique: true });
export default mongoose.model('NotebookCollection', schema);
