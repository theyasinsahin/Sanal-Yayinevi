// Gives accounts from before birth dates were asked the default date, 1 January 2000, marked DEFAULT so
// that the real date can still be asked. Dates given by members are never touched and running it again
// changes nothing. Yasin's decision, 26 December 2026.
//
// Dry run (default, read-only):  BIRTH_DATE_MONGO_URI=... npm run users:birth-dates -- --database betik
// Apply:                         ... npm run users:birth-dates -- --database betik --apply
// A remote database also needs --allow-remote. The URI is never read from .env by this CLI.
import mongoose from 'mongoose';
import { pathToFileURL } from 'node:url';
import User from '../models/user.js';
import { DEFAULT_BIRTH_DATE } from '../services/birthDateService.js';

export async function backfillBirthDates({ apply = false } = {}) {
  // Deleted accounts keep no birth date.
  const missing = { birthDate: { $in: [null, ''] }, isDeleted: { $ne: true } };
  const report = { mode: apply ? 'apply' : 'dry-run', accounts: await User.countDocuments({ isDeleted: { $ne: true } }), missing: await User.countDocuments(missing), updated: 0 };
  if (apply) report.updated = (await User.updateMany(missing, { $set: { birthDate: DEFAULT_BIRTH_DATE, birthDateSource: 'DEFAULT' } }, { timestamps: false })).modifiedCount;
  return report;
}

function parseArgs(args) {
  const values = new Map(), switches = new Set();
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--database' && args[i + 1] && !args[i + 1].startsWith('--')) values.set(args[i], args[++i]);
    else if (['--apply', '--allow-remote'].includes(args[i])) switches.add(args[i]);
    else throw new Error(`Geçersiz seçenek: ${args[i]}`);
  }
  return { values, switches };
}

async function run() {
  const { values, switches } = parseArgs(process.argv.slice(2));
  const uri = process.env.BIRTH_DATE_MONGO_URI, database = values.get('--database');
  if (!uri || !/^[\w-]+$/u.test(database || '')) throw new Error('Açık BIRTH_DATE_MONGO_URI ve --database gerekli.');
  const authority = uri.match(/^mongodb(?:\+srv)?:\/\/([^/?]+)/u)?.[1]?.split('@').at(-1);
  if (!authority) throw new Error('Geçersiz MongoDB bağlantısı.');
  const local = authority.split(',').every(host => /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/iu.test(host));
  if (!local && !switches.has('--allow-remote')) throw new Error('Uzak bağlantı için --allow-remote gerekli.');
  await mongoose.connect(uri, { dbName: database, autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 10000 });
  try { console.log(JSON.stringify(await backfillBirthDates({ apply: switches.has('--apply') }), null, 2)); }
  finally { await mongoose.disconnect(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch(error => { console.error(error.message); process.exit(1); });
}
