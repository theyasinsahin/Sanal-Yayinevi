// Hourly work of the packages. The order matters: learn about payments first, then close, then write to people.
import { defineScheduledJob, hourly } from './scheduler.js';
import { sendReminders } from './subscriptionReminders.js';
import { moveEndedStudents } from './studentPriceService.js';
import { expireDue, reconcileDue } from './subscriptionService.js';

defineScheduledJob('subscriptions', { key: hourly, async run(now) {
  await reconcileDue({ now });
  await expireDue({ now });
  await moveEndedStudents({ now });
  await sendReminders({ now });
} });
