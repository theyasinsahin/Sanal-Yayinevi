import ReadingDay from '../models/readingDay.js';
import { featureEnabled } from '../config/environment.js';
import { getPeriodStart } from '../utils/scorePeriod.js';

export const initializeReadingDays = () => ReadingDay.init();

/** Adds accepted reading time to the member's own day, inside the caller's transaction. */
export async function recordReadingDay({ userId, bookId, chapterId, seconds, now, session }) {
  if (!featureEnabled('readingHistory')) return;
  await ReadingDay.updateOne({ userId, bookId, day: getPeriodStart('daily', now) }, {
    $inc: { seconds }, $addToSet: { chapterIds: chapterId },
  }, { upsert: true, session }).exec();
}
