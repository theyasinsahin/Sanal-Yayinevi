// Derives which readers reached which chapters from existing reading progress. The result is an
// ESTIMATE: opening a book from its last position ticks every earlier chapter automatically, and old
// progress holds no reading time. Records are therefore stored with `estimated: true` and 0 seconds,
// no daily totals are written, and measured records are never changed. Running it again is safe.
//
// Dry run (default, read-only):  CHAPTER_STATS_MONGO_URI=... npm run insights:backfill -- --database betik
// Apply:                         ... npm run insights:backfill -- --database betik --apply
// A remote database also needs --allow-remote. The URI is never read from .env by this CLI.
import mongoose from 'mongoose';
import { pathToFileURL } from 'node:url';
import ReadingProgress from '../models/readingProgress.js';
import ChapterReaderStat from '../models/chapterReaderStat.js';
import Chapter from '../models/chapter.js';
import Book from '../models/book.js';
import User from '../models/user.js';

const BATCH = 200;
const unique = ids => [...new Set(ids.filter(Boolean).map(String))];

async function processBatch(rows, apply) {
  const [books, users, chapters] = await Promise.all([
    Book.find({ _id: { $in: unique(rows.map(row => row.bookId)) }, isDeleted: false }).select('authorId').lean(),
    User.find({ _id: { $in: unique(rows.map(row => row.userId)) }, isDeleted: false }).select('_id').lean(),
    Chapter.find({ _id: { $in: unique(rows.flatMap(row => [row.lastChapterId, ...row.completedChapters || []])) }, isDeleted: false, isHidden: { $ne: true } }).select('bookId').lean(),
  ]);
  const authorOf = new Map(books.map(book => [String(book._id), String(book.authorId)]));
  const active = new Set(users.map(user => String(user._id)));
  const bookOf = new Map(chapters.map(chapter => [String(chapter._id), String(chapter.bookId)]));
  const pairs = rows.filter(row => active.has(String(row.userId)) && authorOf.has(String(row.bookId)) && authorOf.get(String(row.bookId)) !== String(row.userId))
    .flatMap(row => unique([row.lastChapterId, ...row.completedChapters || []])
      .filter(id => bookOf.get(id) === String(row.bookId))
      .map(id => ({ userId: row.userId, bookId: row.bookId, chapterId: new mongoose.Types.ObjectId(id) })));
  if (!pairs.length) return { found: 0, missing: 0 };
  const existing = await ChapterReaderStat.find({ userId: { $in: unique(pairs.map(pair => pair.userId)) }, chapterId: { $in: unique(pairs.map(pair => pair.chapterId)) } }).select('userId chapterId').lean();
  const known = new Set(existing.map(stat => `${stat.userId}:${stat.chapterId}`));
  const missing = pairs.filter(pair => !known.has(`${pair.userId}:${pair.chapterId}`));
  if (apply && missing.length) {
    // $setOnInsert keeps a record that a live reader creates in the meantime.
    await ChapterReaderStat.bulkWrite(missing.map(({ userId, chapterId, bookId }) => ({ updateOne: {
      filter: { userId, chapterId }, update: { $setOnInsert: { bookId, seconds: 0, estimated: true } }, upsert: true } })), { ordered: false });
  }
  return { found: pairs.length, missing: missing.length };
}

export async function backfillChapterStats({ apply = false } = {}) {
  if (apply) await ChapterReaderStat.createIndexes();
  const report = { mode: apply ? 'apply' : 'dry-run', progressRecords: 0, reachedChapters: 0, estimatedRecords: 0 };
  let rows = [];
  const flush = async () => {
    const { found, missing } = await processBatch(rows, apply);
    report.progressRecords += rows.length; report.reachedChapters += found; report.estimatedRecords += missing; rows = [];
  };
  for await (const row of ReadingProgress.find().select('userId bookId lastChapterId completedChapters').lean().cursor()) {
    rows.push(row);
    if (rows.length === BATCH) await flush();
  }
  if (rows.length) await flush();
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
  const uri = process.env.CHAPTER_STATS_MONGO_URI, database = values.get('--database');
  if (!uri || !/^[\w-]+$/u.test(database || '')) throw new Error('Açık CHAPTER_STATS_MONGO_URI ve --database gerekli.');
  const authority = uri.match(/^mongodb(?:\+srv)?:\/\/([^/?]+)/u)?.[1]?.split('@').at(-1);
  if (!authority) throw new Error('Geçersiz MongoDB bağlantısı.');
  const local = authority.split(',').every(host => /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/iu.test(host));
  if (!local && !switches.has('--allow-remote')) throw new Error('Uzak bağlantı için --allow-remote gerekli.');
  await mongoose.connect(uri, { dbName: database, autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 10000 });
  try { console.log(JSON.stringify(await backfillChapterStats({ apply: switches.has('--apply') }), null, 2)); }
  finally { await mongoose.disconnect(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch(error => { console.error(error.message); process.exit(1); });
}
