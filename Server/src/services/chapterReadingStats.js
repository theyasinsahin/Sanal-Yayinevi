import ChapterReaderStat from '../models/chapterReaderStat.js';
import ChapterDailyStat from '../models/chapterDailyStat.js';
import { getPeriodStart } from '../utils/scorePeriod.js';

export const initializeChapterStats = () => Promise.all([ChapterReaderStat.init(), ChapterDailyStat.init()]);

/** Adds accepted reading time to the chapter totals, inside the caller's transaction. */
export async function recordChapterReading({ userId, bookId, chapterId, seconds, now, session }) {
  const before = await ChapterReaderStat.findOneAndUpdate({ userId, chapterId }, {
    $set: { bookId, lastReadAt: now, estimated: false }, $min: { firstReadAt: now }, $inc: { seconds },
  }, { upsert: true, returnDocument: 'before', session }).select('lastReadAt').lean().exec();
  const day = getPeriodStart('daily', now);
  // The previous measured time tells whether this reader is already counted for today.
  const firstToday = !before?.lastReadAt || before.lastReadAt < day;
  await ChapterDailyStat.updateOne({ chapterId, day }, {
    $set: { bookId }, $inc: { seconds, readerCount: firstToday ? 1 : 0 },
  }, { upsert: true, session }).exec();
}
