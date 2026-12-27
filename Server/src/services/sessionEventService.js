// Meetings planned in a room, the reminders members ask for, and the notes a meeting leaves behind.
import Session from '../models/session.js';
import SessionEvent from '../models/sessionEvent.js';
import SessionEventReminder from '../models/sessionEventReminder.js';
import SessionNote from '../models/sessionNote.js';
import User from '../models/user.js';
import { inactiveUserIds } from '../utils/activeUsers.js';
import { actor, fail, id, int, text } from '../utils/serviceGuards.js';
import { isSessionManager } from '../utils/sessionManagers.js';
import { managedSession, screenRoomText } from './sessionHostService.js';
import { withReminders } from './sessionEventView.js';
import { notifyUser } from './notificationService.js';
import { requireSessionRead } from './sessionService.js';

const MINUTE = 60000, DAY = 86400000;
const REMIND_BEFORE = 60 * MINUTE;
const MAX_UPCOMING = 20, PAST_SHOWN = 10, NOTES_SHOWN = 50, YEAR = 366 * DAY;
const dateText = date => new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(date);
const viewerId = context => context.user?._id || context.user?.id || null;
const endOf = event => new Date(event.startsAt.getTime() + event.durationMinutes * MINUTE);

const one = async (event, session, userId) => (await withReminders([event], new Map([[session.id, session]]), userId))[0];
const remindedUsers = eventId => SessionEventReminder.distinct('userId', { eventId });
async function tellReminded(event, session, notification, actorId) {
  for (const userId of await remindedUsers(event._id)) {
    await notifyUser(userId, null, { type: 'SESSION_EVENT', icon: '🗓️', meta: { sessionId: session.id, eventId: event.id }, ...notification }, actorId);
  }
}

export async function scheduleSessionEvent(context, { sessionId, input }, { now = new Date() } = {}) {
  const { user, session } = await managedSession(context, sessionId, 'HOST_SCHEDULE', { open: true });
  const title = text(input.title, 'Başlık', 1, 120), durationMinutes = int(input.durationMinutes, 'Süre (dakika)', 15, 480), startsAt = new Date(input.startsAt);
  if (!(startsAt > now) || startsAt - now > YEAR) throw fail('Başlangıç, bir yıl içinde ileri bir tarih olmalı.');
  const check = screenRoomText(session, { title }, input.maskPersonalInfo);
  const values = { title: check?.values.title ?? title, durationMinutes, startsAt };
  let event;
  if (input.id) {
    const before = await SessionEvent.findOne({ _id: id(input.id), sessionId: session._id, isCanceled: false, startsAt: { $gt: now } });
    if (!before) throw fail('Bu oturum başlamış ya da iptal edilmiş.', 'CONFLICT');
    const moved = before.startsAt.getTime() !== startsAt.getTime();
    event = await SessionEvent.findOneAndUpdate({ _id: before._id, isCanceled: false }, { $set: { ...values, ...(moved && { remindedAt: null }) } }, { returnDocument: 'after', runValidators: true });
    if (!event) throw fail('Bu oturum iptal edilmiş.', 'CONFLICT');
    if (moved) await tellReminded(event, session, { title: 'Oturumun saati değişti', message: `"${event.title}" artık ${dateText(startsAt)} saatinde. Oda: ${session.title}` }, user._id);
  } else {
    if (await SessionEvent.countDocuments({ sessionId: session._id, isCanceled: false, startsAt: { $gt: now } }) >= MAX_UPCOMING) throw fail(`Bir odada en çok ${MAX_UPCOMING} ileri tarihli oturum olabilir.`);
    event = await SessionEvent.create({ ...values, sessionId: session._id, createdBy: user._id });
  }
  await check?.record(session, { authorId: user._id });
  return one(event, session, user._id);
}

export async function cancelSessionEvent(context, { id: eventId }, { now = new Date() } = {}) {
  const found = await SessionEvent.findById(id(eventId));
  if (!found) throw fail('Oturum bulunamadı.', 'NOT_FOUND');
  // Taking a plan back works after the package ends too.
  const { user, session } = await managedSession(context, found.sessionId);
  const event = await SessionEvent.findOneAndUpdate({ _id: found._id, isCanceled: false, startsAt: { $gt: now } }, { $set: { isCanceled: true } }, { returnDocument: 'after' });
  if (!event) throw fail('Bu oturum başlamış ya da zaten iptal edilmiş.', 'CONFLICT');
  await tellReminded(event, session, { title: 'Oturum iptal edildi', message: `"${event.title}" yapılmayacak. Oda: ${session.title}` }, user._id);
  return one(event, session, user._id);
}

export async function sessionEvents(context, { sessionId, accessCode }, { now = new Date() } = {}) {
  const userId = viewerId(context), session = await requireSessionRead(id(sessionId), userId, accessCode, context);
  const all = await SessionEvent.find({ sessionId: session._id, isCanceled: false }).sort({ startsAt: 1 }).lean();
  const next = all.filter(event => endOf(event) > now), past = all.filter(event => endOf(event) <= now).reverse().slice(0, PAST_SHOWN);
  return withReminders([...next, ...past], new Map([[session.id, session]]), userId);
}

export async function upcomingSessionEvents(context, { limit = 12 } = {}, { now = new Date() } = {}) {
  int(limit, 'Kayıt sayısı', 1, 30);
  const userId = viewerId(context), live = { isActive: true, isDeleted: false, createdBy: { $nin: await inactiveUserIds() } };
  const asked = userId ? await SessionEventReminder.distinct('eventId', { userId }) : [];
  const own = userId ? await Session.distinct('_id', { ...live, $or: [{ createdBy: userId }, { coHostIds: userId }] }) : [];
  const events = await SessionEvent.aggregate([
    { $match: { isCanceled: false, startsAt: { $gt: now, $lte: new Date(now.getTime() + 60 * DAY) } } }, { $sort: { startsAt: 1, _id: 1 } },
    { $lookup: { from: Session.collection.name, localField: 'sessionId', foreignField: '_id', as: 'room', pipeline: [{ $match: live }, { $project: { type: 1 } }] } },
    { $match: { 'room.0': { $exists: true }, $or: [{ 'room.type': 'OPEN' }, { sessionId: { $in: own } }, { _id: { $in: asked } }] } }, { $limit: limit },
  ]);
  const rooms = await Session.find({ _id: { $in: events.map(event => event.sessionId) } }).populate('createdBy', 'username fullName profilePicture');
  return withReminders(events, new Map(rooms.map(room => [room.id, room])), userId);
}

export async function setSessionEventReminder(context, { id: eventId, on, accessCode }, { now = new Date() } = {}) {
  const user = await actor(context), event = await SessionEvent.findById(id(eventId)).lean();
  if (!event) throw fail('Oturum bulunamadı.', 'NOT_FOUND');
  if (!on) {
    await SessionEventReminder.deleteOne({ eventId: event._id, userId: user._id });
    return one(event, await Session.findById(event.sessionId), user._id);
  }
  const session = await requireSessionRead(event.sessionId, user._id, accessCode, context);
  if (event.isCanceled || event.startsAt <= now || !session.isActive) throw fail('Bu oturum için hatırlatma kurulamıyor.', 'CONFLICT');
  await SessionEventReminder.updateOne({ eventId: event._id, userId: user._id }, { $setOnInsert: { eventId: event._id, userId: user._id } }, { upsert: true });
  return one(event, session, user._id);
}

/** Tells those who asked, an hour before the start. The key makes a repeated run harmless. */
export async function sendEventReminders({ now = new Date() } = {}) {
  const due = await SessionEvent.find({ remindedAt: null, isCanceled: false, startsAt: { $gt: now, $lte: new Date(now.getTime() + REMIND_BEFORE) } }).limit(100);
  for (const event of due) {
    const session = await Session.findOne({ _id: event.sessionId, isActive: true, isDeleted: false });
    const owner = session?.type === 'FOLLOWERS_ONLY' && await User.findById(session.createdBy).select('followers').lean();
    for (const userId of session ? await remindedUsers(event._id) : []) {
      // Somebody who stopped following can no longer enter.
      if (owner && !isSessionManager(session, userId) && !owner.followers?.some(follower => String(follower) === String(userId))) continue;
      try {
        await notifyUser(userId, null, { type: 'SESSION_EVENT', icon: '🗓️', title: 'Oturum birazdan başlıyor', message: `"${event.title}" ${dateText(event.startsAt)} saatinde. Oda: ${session.title}`,
          meta: { sessionId: session.id, eventId: event.id }, dedupKey: `session-event:${event.id}:${event.startsAt.getTime()}:${userId}` });
      } catch (error) { if (error.code !== 11000) throw error; }
    }
    await SessionEvent.updateOne({ _id: event._id, startsAt: event.startsAt }, { $set: { remindedAt: now } });
  }
}

const noteView = async (notes, session, userId) => {
  const events = await SessionEvent.find({ _id: { $in: notes.map(note => note.eventId).filter(Boolean) } }).lean();
  const shown = new Map((await withReminders(events, new Map([[session.id, session]]), userId)).map(event => [event.id, event]));
  const authors = await User.find({ _id: { $in: notes.map(note => note.authorId) }, isDeleted: false, isActive: { $ne: false } }).select('username fullName profilePicture');
  return notes.map(note => ({ id: note.id, text: note.text, publishedAt: note.publishedAt, createdAt: note.createdAt, event: shown.get(String(note.eventId)) || null, author: authors.find(author => author.id === String(note.authorId)) || null }));
};

export async function saveSessionNote(context, { sessionId, input }, { now = new Date() } = {}) {
  // A closed room still takes its notes: they are usually written after the meeting.
  const { user, session } = await managedSession(context, sessionId, 'HOST_ARCHIVE');
  const written = text(input.text, 'Not', 1, 5000);
  if (input.eventId && !await SessionEvent.exists({ _id: id(input.eventId), sessionId: session._id })) throw fail('Oturum bulunamadı.', 'NOT_FOUND');
  const check = input.publish ? screenRoomText(session, { note: written }, input.maskPersonalInfo) : null;
  const values = { text: check?.values.note ?? written, eventId: input.eventId || null };
  let note;
  if (input.id) {
    note = await SessionNote.findOne({ _id: id(input.id), sessionId: session._id });
    if (!note) throw fail('Not bulunamadı.', 'NOT_FOUND');
    note.set({ ...values, publishedAt: input.publish ? note.publishedAt || now : null });
    await note.save();
  } else note = await SessionNote.create({ ...values, sessionId: session._id, authorId: user._id, publishedAt: input.publish ? now : null });
  await check?.record(session, { authorId: user._id });
  return (await noteView([note], session, user._id))[0];
}

export async function deleteSessionNote(context, { id: noteId }) {
  const note = await SessionNote.findById(id(noteId));
  if (!note) throw fail('Not bulunamadı.', 'NOT_FOUND');
  await managedSession(context, note.sessionId);
  await note.deleteOne();
  return true;
}

export async function sessionNotes(context, { sessionId, accessCode }) {
  const userId = viewerId(context), session = await requireSessionRead(id(sessionId), userId, accessCode, context);
  const notes = await SessionNote.find({ sessionId: session._id, ...(isSessionManager(session, userId) ? {} : { publishedAt: { $type: 'date' } }) }).sort({ createdAt: -1 }).limit(NOTES_SHOWN);
  return noteView(notes, session, userId);
}
