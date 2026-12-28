// Counts, exports and (only when asked by hand) deletes the records of the print funding system that
// was removed on 26 December 2026. It works on collection names, because the models no longer exist.
// Print interest ("Basılmasını istiyorum") is still in use and is deliberately not listed.
//
// Count only (default):  PRINT_ARCHIVE_MONGO_URI=... npm run archive:print-funding
// Write JSON files:      ... npm run archive:print-funding -- --export <new directory>
// Export, then delete:   ... npm run archive:print-funding -- --export <new directory> --drop
// It always stops when NODE_ENV=production. A remote database also needs --allow-remote. The URI is never read from .env by this CLI.
import mongoose from 'mongoose';
import { mkdir, open, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const archivedCollections = [
  'bookprintversions', 'campaignsupporters', 'campaignupdates', 'fundingcampaigns', 'fundingledgers', 'fundingpayments',
  'fundingpaymentevents', 'fundingrefunds', 'iyzicocheckouts', 'paymentreservations', 'printapplications', 'printassets',
  'printaudits', 'printoutboxes', 'printpreorders', 'printtariffs', 'sandboxcharges', 'transactions',
];

export function parseArguments(args) {
  const options = { exportDirectory: null, drop: false, allowRemote: false };
  let dryRun = false;
  for (let index = 0; index < args.length; index++) {
    if (args[index] === '--dry-run') dryRun = true;
    else if (args[index] === '--drop') options.drop = true;
    else if (args[index] === '--allow-remote') options.allowRemote = true;
    else if (args[index] === '--export') {
      options.exportDirectory = args[++index];
      if (!options.exportDirectory || options.exportDirectory.startsWith('--')) throw new Error('--export için bir dizin yazın.');
    } else throw new Error(`Bilinmeyen seçenek: ${args[index]}`);
  }
  if (dryRun && (options.drop || options.exportDirectory)) throw new Error('--dry-run diğer seçeneklerle birlikte kullanılamaz.');
  return options;
}

export const isLocalDatabase = uri => (uri.match(/^mongodb:\/\/([^/?]+)/u)?.[1]?.split('@').at(-1).split(',') || ['remote'])
  .every(host => /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/iu.test(host));

// Encrypted addresses are written exactly as stored. 'wx' refuses to overwrite an earlier export.
async function exportCollection(db, name, directory) {
  const file = await open(join(directory, `${name}.json`), 'wx', 0o600);
  let written = 0;
  try {
    await file.write('[');
    for await (const record of db.collection(name).find().sort({ _id: 1 })) {
      await file.write(`${written ? ',' : ''}\n${mongoose.mongo.BSON.EJSON.stringify(record)}`);
      written++;
    }
    await file.write('\n]\n');
    await file.sync();
  } finally { await file.close(); }
  return written;
}

export async function archivePrintFundingData(db, { exportDirectory = null, drop = false } = {}, env = process.env) {
  if (env.NODE_ENV === 'production') throw new Error('Bu betik üretim ortamında çalışmaz.');
  if (drop && !exportDirectory) throw new Error('--drop yalnızca aynı çalıştırmada --export ile kullanılabilir.');
  const existing = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map(item => item.name));
  const counts = {};
  for (const name of archivedCollections) counts[name] = existing.has(name) ? await db.collection(name).countDocuments() : 0;
  const report = { mode: drop ? 'export-and-drop' : exportDirectory ? 'export' : 'dry-run', counts, exported: false, dropped: [] };
  if (!exportDirectory) return report;

  const directory = resolve(exportDirectory), exportedCounts = {};
  await mkdir(directory, { recursive: true, mode: 0o700 });
  for (const name of archivedCollections.filter(item => counts[item])) exportedCounts[name] = await exportCollection(db, name, directory);
  await writeFile(join(directory, 'manifest.json'), `${JSON.stringify({ exportedAt: new Date().toISOString(), counts: exportedCounts }, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
  report.exported = true;
  if (!drop) return report;

  // Nothing is deleted unless every collection still holds exactly what was written to disk.
  for (const [name, count] of Object.entries(exportedCounts)) {
    if (await db.collection(name).countDocuments() !== count) throw new Error(`${name} dışa aktarım sırasında değişti; hiçbir kayıt silinmedi.`);
  }
  for (const name of Object.keys(exportedCounts)) { await db.collection(name).drop(); report.dropped.push(name); }
  return report;
}

async function main() {
  const options = parseArguments(process.argv.slice(2));
  if (process.env.NODE_ENV === 'production') throw new Error('Bu betik üretim ortamında çalışmaz.');
  const uri = process.env.PRINT_ARCHIVE_MONGO_URI;
  if (!uri) throw new Error('PRINT_ARCHIVE_MONGO_URI gerekli.');
  if (!options.allowRemote && !isLocalDatabase(uri)) throw new Error('Uzak veritabanı için --allow-remote gerekli.');
  await mongoose.connect(uri, { autoCreate: false, autoIndex: false, serverSelectionTimeoutMS: 10000 });
  try { console.log(JSON.stringify(await archivePrintFundingData(mongoose.connection.db, options), null, 2)); }
  finally { await mongoose.disconnect(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Driver errors can contain the connection string, so only our own messages are printed.
  main().catch(error => { console.error(/^Mongo/.test(error.name) ? 'Veritabanına bağlanılamadı veya işlem tamamlanamadı.' : error.message); process.exitCode = 1; });
}
