// What the host package adds to a room: its page, co-hosts, numbers and archive. docs/session-access.md
import Session from '../models/session.js';
import SessionEntry from '../models/sessionEntry.js';
import SessionEvent from '../models/sessionEvent.js';
import SessionEventReminder from '../models/sessionEventReminder.js';
import SessionNote from '../models/sessionNote.js';
import User from '../models/user.js';
import { actor, fail, id, page as pageNumber, text } from '../utils/serviceGuards.js';
import { isSessionManager, isSessionOwner } from '../utils/sessionManagers.js';
import { usernameKey } from '../utils/usernamePolicy.js';
import * as entitlements from './entitlementService.js';
import { moderate } from './moderation/cases.js';
import { withReminders } from './sessionEventView.js';
import { notifyUser } from './notificationService.js';
import { usersBlocking } from './userBlockService.js';

export const MAX_COHOSTS = 3;
const PAGE_SIZE = 10, EVENTS_IN_STATS = 20, DAY = 86400000;
const people = ['createdBy', 'username fullName profilePicture'];

/**
 * The room, once the signed-in member may use this part of the host package in it. The package is the owner's: a co-host
 * needs none, and is not shown a package card for somebody else's.
 */
export async function managedSession(context, sessionId, key, { ownerOnly = false, open = false } = {}) {
  const user = await actor(context);
  const session = await Session.findOne({ _id: id(sessionId), isDeleted: false }).exec();
  if (!session || !isSessionManager(session, user._id)) throw fail('Oda bulunamadı.', 'NOT_FOUND');
  const owner = isSessionOwner(session, user._id);
  if (ownerOnly && !owner) throw fail('Bunu yalnızca odayı açan kişi yapabilir.', 'FORBIDDEN');
  if (key && owner) await entitlements.require(context, key);
  else if (key && !await entitlements.has(session.createdBy, key)) throw fail('Bu özellik şu an bu odada açık değil.', 'FORBIDDEN');
  if (open && !session.isActive) throw fail('Bu oda kapatılmış.', 'CONFLICT');
  return { user, session };
}
/** Only the texts of public rooms are checked before they are saved, as with the messages in them. */
export const screenRoomText = (session, fields, maskPersonalInfo) => session.type === 'OPEN' ? moderate('SESSION', fields, { maskPersonalInfo, holdable: false }) : null;

export async function updateSessionPage(context, { sessionId, input }) {
  const { user, session } = await managedSession(context, sessionId, 'HOST_ROOM_PAGE', { open: true });
  const fields = { title: text(input.title, 'Başlık', 1, 150), description: text(input.description, 'Açıklama', 0, 2000), rules: text(input.rules, 'Kurallar', 0, 2000) };
  const check = screenRoomText(session, fields, input.maskPersonalInfo);
  const updated = await Session.findOneAndUpdate({ _id: session._id, isDeleted: false }, { $set: check?.values ?? fields }, { returnDocument: 'after', runValidators: true }).populate(...people);
  await check?.record(updated, { authorId: user._id });
  return updated;
}

export async function setSessionCoHosts(context, { sessionId, usernames }) {
  const { user, session } = await managedSession(context, sessionId, 'HOST_COHOST', { ownerOnly: true, open: true });
  const names = [...new Set(usernames.map(name => text(name, 'Kullanıcı adı', 1, 60).replace(/^@/, '')))];
  if (names.length > MAX_COHOSTS) throw fail(`Bir odada en çok ${MAX_COHOSTS} ortak ev sahibi olabilir.`);
  const keys = names.map(usernameKey);
  const found = await User.find({ $or: [{ username: { $in: names } }, { usernameKey: { $in: keys } }], isDeleted: false, isActive: { $ne: false }, _id: { $nin: await usersBlocking(user._id) } }).select('username usernameKey').lean();
  const picked = names.map((name, index) => {
    const person = found.find(item => item.username === name || item.usernameKey === keys[index]);
    // One answer for an unknown name and for somebody who blocked the owner.
    if (!person || String(person._id) === user.id) throw fail(`@${name} ortak ev sahibi yapılamıyor.`);
    return person;
  });
  const before = (session.coHostIds || []).map(String), coHostIds = [...new Set(picked.map(person => String(person._id)))];
  const updated = await Session.findOneAndUpdate({ _id: session._id, isDeleted: false }, { $set: { coHostIds } }, { returnDocument: 'after' }).populate(...people);
  for (const coHostId of coHostIds.filter(value => !before.includes(value))) {
    await notifyUser(coHostId, null, { type: 'SESSION_COHOST', icon: '🤝', title: 'Ortak ev sahibi oldun', message: `"${session.title}" odasının ortak ev sahibisin. İstemezsen odadan ayrılabilirsin.`, meta: { sessionId: session.id } }, user._id);
  }
  return updated;
}

export async function leaveSessionCoHosts(context, { sessionId }) {
  const user = await actor(context);
  const { modifiedCount } = await Session.updateOne({ _id: id(sessionId), coHostIds: user._id }, { $pull: { coHostIds: user._id } });
  return modifiedCount > 0;
}

const written = sessionId => ({ sessionId, isDeleted: false });
const countWriters = [{ $group: { _id: '$userId', messages: { $sum: 1 } } }, { $group: { _id: null, participants: { $sum: 1 }, messages: { $sum: '$messages' } } }];

/** Numbers only: no names, no presence. */
export async function sessionStats(context, { sessionId }, { now = new Date() } = {}) {
  const { session } = await managedSession(context, sessionId, 'HOST_ROOM_STATS');
  const [[totals], recent, past] = await Promise.all([
    SessionEntry.aggregate([{ $match: written(session._id) }, { $group: { _id: '$userId', messages: { $sum: 1 }, first: { $min: '$createdAt' }, last: { $max: '$createdAt' } } },
      { $group: { _id: null, participants: { $sum: 1 }, messages: { $sum: '$messages' }, first: { $min: '$first' }, last: { $max: '$last' } } }]),
    SessionEntry.distinct('userId', { ...written(session._id), createdAt: { $gte: new Date(now.getTime() - 30 * DAY) } }),
    SessionEvent.find({ sessionId: session._id, isCanceled: false, startsAt: { $lte: now } }).sort({ startsAt: -1 }).lean(),
  ]);
  const endOf = event => new Date(event.startsAt.getTime() + event.durationMinutes * 60000);
  const over = past.filter(event => endOf(event) <= now);
  const latest = past.slice(0, EVENTS_IN_STATS), shown = await withReminders(latest, new Map([[session.id, session]]), context.user._id);
  const events = await Promise.all(latest.map(async (event, index) => {
    const [row] = await SessionEntry.aggregate([{ $match: { ...written(session._id), createdAt: { $gte: event.startsAt, $lt: endOf(event) } } }, ...countWriters]);
    return { event: shown[index], messages: row?.messages || 0, participants: row?.participants || 0 };
  }));
  return { messages: totals?.messages || 0, participants: totals?.participants || 0, recentParticipants: recent.length,
    firstMessageAt: totals?.first || null, lastMessageAt: totals?.last || null, spanMinutes: totals ? Math.round((totals.last - totals.first) / 60000) : 0,
    plannedMinutes: over.reduce((sum, event) => sum + event.durationMinutes, 0), events };
}

export async function sessionArchive(context, { page = 1 } = {}) {
  const user = await actor(context); pageNumber(page);
  await entitlements.require(context, 'HOST_ARCHIVE');
  const filter = { createdBy: user._id, isActive: false, isDeleted: false };
  const [rooms, total] = await Promise.all([
    Session.find(filter).sort({ updatedAt: -1, _id: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).populate(...people),
    Session.countDocuments(filter),
  ]);
  const ids = rooms.map(room => room._id);
  const counts = async (Model, extra) => new Map((await Model.aggregate([{ $match: { sessionId: { $in: ids }, ...extra } }, { $group: { _id: '$sessionId', count: { $sum: 1 } } }])).map(row => [String(row._id), row.count]));
  const [messages, notes, events] = await Promise.all([counts(SessionEntry, { isDeleted: false }), counts(SessionNote, {}), counts(SessionEvent, { isCanceled: false })]);
  return { items: rooms.map(session => ({ session, closedAt: session.closedAt || session.updatedAt, messages: messages.get(session.id) || 0, noteCount: notes.get(session.id) || 0, eventCount: events.get(session.id) || 0 })),
    total, page, totalPages: Math.ceil(total / PAGE_SIZE) };
}

/** Called when an account is removed: its rooms are archived elsewhere, what hangs on them goes here. */
export async function eraseRoomRecords(userId) {
  const rooms = await Session.distinct('_id', { createdBy: userId });
  const events = await SessionEvent.distinct('_id', { sessionId: { $in: rooms } });
  await Promise.all([
    SessionEventReminder.deleteMany({ $or: [{ userId }, { eventId: { $in: events } }] }),
    SessionEvent.deleteMany({ sessionId: { $in: rooms } }),
    SessionNote.deleteMany({ $or: [{ authorId: userId }, { sessionId: { $in: rooms } }] }),
    Session.updateMany({ coHostIds: userId }, { $pull: { coHostIds: userId } }),
  ]);
}
