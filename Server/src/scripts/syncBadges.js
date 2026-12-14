// Usage: npm run badges:sync [-- --apply]
// Dry run by default: lists what would change on the connected database and writes nothing.
import 'dotenv/config';
import mongoose from 'mongoose';
import { syncBadgeCopy } from '../services/badgeCopySync.js';

const args = process.argv.slice(2);
try {
  if (args.some(arg => arg !== '--apply')) throw new Error('Kullanım: npm run badges:sync [-- --apply]');
  const apply = args.includes('--apply');
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!uri) throw new Error('MONGODB_URI veya MONGO_URI gerekli.');
  // Index/collection creation must not write during a dry run either.
  await mongoose.connect(uri, { autoIndex: false, autoCreate: false });
  const report = await syncBadgeCopy({ apply });
  for (const { key, fields } of report.changes) {
    console.log(`${key}:`);
    for (const [field, { from, to }] of Object.entries(fields)) console.log(`  ${field}: ${JSON.stringify(from)} -> ${JSON.stringify(to)}`);
  }
  if (report.missing.length) console.log(`Veritabanında olmayan rozetler (npm run seed:badges ekler): ${report.missing.join(', ')}`);
  console.log(`${apply ? 'Güncellendi' : 'Güncellenecek (uygulamak için --apply)'}: ${report.changes.length}; değişmeyen: ${report.unchanged}; eksik: ${report.missing.length}.`);
} catch (error) { console.error(error.message); process.exitCode = 1; }
finally { await mongoose.disconnect(); }
