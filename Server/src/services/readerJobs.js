import { defineScheduledJob } from './scheduler.js';
import { runWeeklyReports, weeklyReportSlot } from './weeklyReportService.js';
import { runYearInReviews, yearInReviewSlot } from './yearInReviewService.js';

defineScheduledJob('weekly-reports', { key: weeklyReportSlot, run: now => runWeeklyReports({ now }) });
defineScheduledJob('year-in-review', { key: yearInReviewSlot, run: now => runYearInReviews({ now }) });
