import * as reports from '../../services/weeklyReportService.js';

export default {
  Query: { weeklyReport: (_, args, context) => reports.weeklyReport(context, args), weeklyReportWeeks: (_, __, context) => reports.weeklyReportWeeks(context) },
  WeeklyReport: {
    week: report => reports.dayName(report.weekStart), imageUrl: report => reports.reportImageUrl(report), hasActivity: report => reports.hasActivity(report.data),
    ...Object.fromEntries(['minutes', 'genres', 'books', 'chapters', 'activeDays', 'streak', 'points', 'badges', 'near'].map(key => [key, report => report.data[key]])),
    topBooks: async ({ data }) => { const open = await reports.openBookIds(data.topBooks.map(book => book.bookId)); return data.topBooks.map(book => ({ ...book, bookId: open.has(book.bookId) ? book.bookId : null })); },
    topLine: async ({ data: { topLine } }) => topLine && { ...topLine, bookId: (await reports.openBookIds([topLine.bookId])).has(topLine.bookId) ? topLine.bookId : null },
  },
};
