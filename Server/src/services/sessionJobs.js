// Reminders are due to the minute, so no slot is kept; each one carries its own key.
import { defineScheduledJob } from './scheduler.js';
import { sendEventReminders } from './sessionEventService.js';

defineScheduledJob('session-event-reminders', { run: now => sendEventReminders({ now }) });
