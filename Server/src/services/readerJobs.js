import { defineScheduledJob } from './scheduler.js';
import { runWeeklyReports, weeklyReportSlot } from './weeklyReportService.js';

defineScheduledJob('weekly-reports', { key: weeklyReportSlot, run: now => runWeeklyReports({ now }) });
