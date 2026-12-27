import { openBookIds } from '../../services/weeklyReportService.js';
import * as years from '../../services/yearInReviewService.js';

const withOpenBooks = async rows => { const open = await openBookIds(rows.map(row => row.bookId)); return rows.map(row => ({ ...row, bookId: open.has(row.bookId) ? row.bookId : null })); };
const own = ['minutes', 'genres', 'books', 'chapters', 'finishedBooks', 'activeDays', 'longestStreak', 'points', 'badges', 'author'];
export default {
  Query: { yearInReview: (_, args, context) => years.yearInReview(context, args), yearInReviewYears: (_, __, context) => years.yearInReviewYears(context) },
  YearInReview: {
    hasActivity: record => years.hasActivity(record.data),
    ...Object.fromEntries(own.map(key => [key, record => record.data[key]])),
    topBooks: ({ data }) => withOpenBooks(data.topBooks), quotes: ({ data }) => withOpenBooks(data.quotes),
    topLine: async ({ data }) => data.topLine && (await withOpenBooks([data.topLine]))[0],
    imageUrl: record => years.yearImageUrl(record, 'okur'), authorImageUrl: record => record.data.author?.readers ? years.yearImageUrl(record, 'yazar') : null,
  },
};
