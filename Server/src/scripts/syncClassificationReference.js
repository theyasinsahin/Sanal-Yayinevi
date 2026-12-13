import 'dotenv/config';
import mongoose from 'mongoose';
import { previewClassificationReference, seedClassification } from '../services/classificationService.js';

// Brings the audience values, the "Tarif" genre and the starter tags of a live database in line with src/data/classification.js.
// Safe to run again: it only adds what is missing, fixes audience order and renames the untouched "Genel Okur".
// Dry run by default; pass --apply to write.
const args = process.argv.slice(2);
try {
  if (args.some(arg => arg !== '--apply')) throw new Error('Usage: npm run classification:reference [-- --apply]');
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!uri) throw new Error('MONGODB_URI or MONGO_URI is required.');
  await mongoose.connect(uri, { autoIndex: false, autoCreate: false });
  const changes = await previewClassificationReference();
  console.log(changes.length ? changes.map(change => JSON.stringify(change)).join('\n') : 'Nothing to change.');
  if (changes.some(change => change.action === 'conflict')) throw new Error('A genre with the same name but a different code exists; resolve it before applying.');
  if (args.includes('--apply')) { await seedClassification(); console.log(`Applied ${changes.length} change(s).`); }
  else console.log('Dry run: nothing was written. Pass --apply to write.');
} catch (error) { console.error(error.message); process.exitCode = 1; }
finally { await mongoose.disconnect(); }
