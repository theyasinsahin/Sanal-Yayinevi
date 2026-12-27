// What one member did between two moments, from their own records only. The weekly report and the year in review are
// both made of this. Nothing here looks at another member's reading.
import mongoose from 'mongoose';
import Badge from '../models/badge.js';
import Book from '../models/book.js';
import Genre from '../models/genre.js';
import PointEvent from '../models/pointEvent.js';
import ReadingDay from '../models/readingDay.js';
import ReadingProgress from '../models/readingProgress.js';
import SharedHighlight from '../models/sharedHighlight.js';
import UserBadge from '../models/userBadge.js';
import UserScore from '../models/userScore.js';
import { getPeriodStart } from '../utils/scorePeriod.js';
import { topBadges } from './badgeTiers.js';

const NO_GENRE = 'Türü belirtilmemiş';
/** The day before or after, as Istanbul counts days. Noon is far from both ends, whatever the clock does. */
export const shiftDay = (day, days) => getPeriodStart('daily', new Date(day.getTime() + days * 86400000 + 43200000));

/** Whole minutes for each part that add up to the whole minutes of the total. */
export function wholeMinutes(parts) {
  const total = Math.floor(parts.reduce((sum, part) => sum + part.seconds, 0) / 60 + 1e-6);
  const rows = parts.map(part => ({ ...part, minutes: Math.floor(part.seconds / 60 + 1e-6) }));
  let left = total - rows.reduce((sum, row) => sum + row.minutes, 0);
  for (const row of [...rows].sort((a, b) => b.seconds % 60 - a.seconds % 60)) { if (left < 1) break; row.minutes++; left--; }
  return { total, rows: rows.sort((a, b) => b.minutes - a.minutes || b.seconds - a.seconds || a.name.localeCompare(b.name, 'tr')).map(({ seconds, ...row }) => row) };
}

/** Consecutive reading days: the longest run inside the range, and the one that ends on its last reading day, counted back beyond the range. */
export function streaks(days, from) {
  const times = new Set(days.map(day => day.getTime())), sorted = [...times].sort((a, b) => a - b).map(time => new Date(time)), inside = sorted.filter(day => day >= from);
  let longest = 0, run = 0, current = 0;
  for (const [index, day] of inside.entries()) { run = index && shiftDay(day, -1).getTime() === inside[index - 1].getTime() ? run + 1 : 1; longest = Math.max(longest, run); }
  for (let day = inside.at(-1); day && times.has(day.getTime()); day = shiftDay(day, -1)) current++;
  return { longest, current };
}

export async function recap(userId, from, to) {
  const owner = new mongoose.Types.ObjectId(String(userId)), range = { $gte: from, $lt: to };
  const [read, earlier, points, earned, finished, lines] = await Promise.all([
    ReadingDay.find({ userId: owner, day: range }).lean(), ReadingDay.distinct('day', { userId: owner, day: { $lt: from } }),
    PointEvent.aggregate([{ $match: { userId: owner, createdAt: range } }, { $group: { _id: null, points: { $sum: '$points' } } }]),
    UserBadge.find({ userId: owner, earnedAt: range }).populate('badgeId', 'name icon condition').lean(),
    ReadingProgress.countDocuments({ userId: owner, isCompleted: true, completedAt: range }),
    SharedHighlight.find({ ownerId: owner, createdAt: range }).select('anchor.text bookId recipients createdAt').lean(),
  ]);
  // The line shown to the most people; between equals the newest.
  const line = lines.sort((a, b) => b.recipients.length - a.recipients.length || b.createdAt - a.createdAt)[0];
  const secondsOf = new Map();
  for (const row of read) secondsOf.set(String(row.bookId), (secondsOf.get(String(row.bookId)) || 0) + row.seconds);
  const books = await Book.find({ _id: { $in: [...secondsOf.keys(), ...(line ? [line.bookId] : [])] } }).select('title genreIds').lean(), bookOf = new Map(books.map(book => [String(book._id), book]));
  const genres = await Genre.find({ _id: { $in: books.flatMap(book => book.genreIds || []) } }).select('name').lean(), genreOf = new Map(genres.map(genre => [String(genre._id), genre.name]));
  const genreSeconds = new Map();
  for (const [bookId, seconds] of secondsOf) {
    // A book of two genres gives half of its time to each, so the genres never add up to more than was read.
    const names = (bookOf.get(bookId)?.genreIds || []).map(genreId => genreOf.get(String(genreId))).filter(Boolean);
    for (const name of names.length ? names : [NO_GENRE]) genreSeconds.set(name, (genreSeconds.get(name) || 0) + seconds / (names.length || 1));
  }
  const byGenre = wholeMinutes([...genreSeconds].map(([name, seconds]) => ({ name, seconds })));
  const byBook = wholeMinutes([...secondsOf].map(([bookId, seconds]) => ({ bookId, name: bookOf.get(bookId)?.title || 'Yayından kalkmış kitap', seconds })));
  const days = [...new Set(read.map(row => row.day.getTime()))].map(time => new Date(time)), { longest, current } = streaks([...days, ...earlier], from);
  return {
    minutes: byGenre.total, genres: byGenre.rows, topBooks: byBook.rows.slice(0, 5).map(({ name, ...row }) => ({ ...row, title: name })),
    books: secondsOf.size, chapters: new Set(read.flatMap(row => row.chapterIds.map(String))).size, finishedBooks: finished,
    activeDays: days.length, streak: current, longestStreak: longest, points: points[0]?.points || 0, lines: lines.length,
    badges: topBadges(earned.map(row => row.badgeId).filter(Boolean)).map(({ name, icon }) => ({ name, icon })),
    topLine: line ? { text: line.anchor.text, bookId: String(line.bookId), bookTitle: bookOf.get(String(line.bookId))?.title || '', people: line.recipients.length } : null,
  };
}

const UNITS = { commentsCreated: 'yorum', quotesCreated: 'alıntı', repostsCreated: 'yeniden paylaşım', minutesRead: 'dakika okuma', booksPublished: 'yayımlanan kitap', chaptersAdded: 'bölüm', sessionEntriesCreated: 'oda yazısı' };
/** The next badge of each ladder that is at least half done, the closest first. */
export async function badgesNear(userId, most = 3) {
  const [badges, score, earned] = await Promise.all([Badge.find().lean(), UserScore.findOne({ userId }).select('stats').lean(), UserBadge.distinct('badgeId', { userId })]);
  const have = new Set(earned.map(String)), next = new Map();
  for (const badge of badges.sort((a, b) => a.condition.threshold - b.condition.threshold)) {
    const { stat, threshold } = badge.condition, done = score?.stats?.[stat] || 0;
    if (!have.has(String(badge._id)) && done < threshold && !next.has(stat)) next.set(stat, { name: badge.name, icon: badge.icon, remaining: threshold - done, unit: UNITS[stat] || 'adım', share: done / threshold });
  }
  return [...next.values()].filter(badge => badge.share >= 0.5).sort((a, b) => b.share - a.share).slice(0, most).map(({ share, ...badge }) => badge);
}
