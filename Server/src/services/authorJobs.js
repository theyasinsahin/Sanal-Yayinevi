// Work of the author package that is due to the minute. Every item is claimed on its own, so no slot is kept.
import { defineScheduledJob } from './scheduler.js';
import { runQueuedExports } from './bookExportService.js';
import { publishDueChapters } from './chapterScheduleService.js';

defineScheduledJob('scheduled-chapters', { run: now => publishDueChapters({ now }) });
defineScheduledJob('book-exports', { run: () => runQueuedExports() });
