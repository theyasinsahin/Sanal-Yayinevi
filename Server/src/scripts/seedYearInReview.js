// Gives one member of the Docker development database a sample reading year and makes its summary, so that
// /yilin/<year> and its cards can be reviewed before a real year has passed. Development only.
//
//   ./dev year <username>            make the sample (safe to repeat)
//   ./dev year <username> --remove   delete the sample days and the summary
import '../config/environment.js';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import mongoose from 'mongoose';
import Book from '../models/book.js';
import ReadingDay from '../models/readingDay.js';
import User from '../models/user.js';
import YearInReview from '../models/yearInReview.js';
import { assertDockerDevelopment } from '../config/dockerDevelopment.js';
import { ensureYear, FIRST_YEAR } from '../services/yearInReviewService.js';

const inYear = year => ({ $gte: new Date(`${year}-01-01T00:00:00+03:00`), $lt: new Date(`${year + 1}-01-01T00:00:00+03:00`) });

export async function removeSampleYear(username, year = FIRST_YEAR) {
  const user = await User.findOne({ username }).select('_id');
  if (!user) throw new Error('No such member.');
  await Promise.all([ReadingDay.deleteMany({ userId: user._id, day: inYear(year) }), YearInReview.deleteMany({ userId: user._id, year })]);
}

/** The same days every time: two of every three days, three books, more on the weekend. */
export async function seedSampleYear(username, year = FIRST_YEAR) {
  await removeSampleYear(username, year);
  const user = await User.findOne({ username }).select('_id');
  const books = await Book.find({ digitalStatus: 'PUBLISHED', isDeleted: false, kind: { $ne: 'PRINTED' }, authorId: { $ne: user._id } }).sort({ _id: 1 }).limit(3).select('_id');
  if (!books.length) throw new Error('Run ./dev demo first: there is no published book to read.');
  const { $gte: first, $lt: end } = inYear(year), rows = [];
  for (let index = 0; first.getTime() + index * 86400000 < end.getTime(); index++) {
    if (index % 3 === 2 && index % 30 > 12) continue;
    const day = new Date(first.getTime() + index * 86400000);
    rows.push({ userId: user._id, bookId: books[Math.floor(index / 45) % books.length]._id, day, seconds: 60 * (12 + index % 7 * 4), chapterIds: [new mongoose.Types.ObjectId()] });
  }
  await ReadingDay.insertMany(rows);
  return ensureYear(user._id, year, new Date(`${year + 1}-01-02T12:00:00+03:00`));
}

async function main() {
  assertDockerDevelopment();
  const [username, option] = process.argv.slice(2);
  if (!username) throw new Error('Usage: ./dev year <username> [--remove]');
  await mongoose.connect(process.env.MONGO_URI);
  try {
    if (option === '--remove') { await removeSampleYear(username); console.log('Sample year removed.'); return; }
    const { year, data } = await seedSampleYear(username);
    console.log(JSON.stringify({ database: 'betik_dev', page: `/yilin/${year}`, minutes: data.minutes, activeDays: data.activeDays }));
  } finally { await mongoose.disconnect(); }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch(error => { console.error('Sample year failed:', error.message); process.exitCode = 1; });
}
