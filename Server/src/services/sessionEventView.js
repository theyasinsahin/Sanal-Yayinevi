import SessionEventReminder from '../models/sessionEventReminder.js';

/** Events as the API shows them: with the room, the viewer's own reminder and how many asked for one. */
export async function withReminders(events, sessions, userId) {
  const ids = events.map(event => event._id);
  const [counts, mine] = await Promise.all([
    SessionEventReminder.aggregate([{ $match: { eventId: { $in: ids } } }, { $group: { _id: '$eventId', count: { $sum: 1 } } }]),
    userId ? SessionEventReminder.distinct('eventId', { eventId: { $in: ids }, userId }) : [],
  ]);
  const countOf = new Map(counts.map(row => [String(row._id), row.count])), reminded = new Set(mine.map(String));
  return events.map(event => ({ id: String(event._id), title: event.title, startsAt: event.startsAt, durationMinutes: event.durationMinutes, isCanceled: event.isCanceled,
    session: sessions.get(String(event.sessionId)), reminded: reminded.has(String(event._id)), reminderCount: countOf.get(String(event._id)) || 0 }));
}
