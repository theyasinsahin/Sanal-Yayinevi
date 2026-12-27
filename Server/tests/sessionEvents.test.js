import { connect, clearDatabase, closeDatabase } from './db.js';
import { DAY, member, onSale, subscription } from './subscriptionFixtures.js';
import { approved, roomOf, run } from './sessionFixtures.js';
import Notification from '../src/models/notification.js';
import Session from '../src/models/session.js';
import SessionEvent from '../src/models/sessionEvent.js';
import SessionEventReminder from '../src/models/sessionEventReminder.js';
import User from '../src/models/user.js';
import { sendEventReminders } from '../src/services/sessionEventService.js';
import { eraseRoomRecords } from '../src/services/sessionHostService.js';

let owner, reader, id;
beforeAll(connect, 60000);
afterAll(closeDatabase);
afterEach(clearDatabase);
beforeEach(() => onSale(async () => { [owner, reader] = [await member(), await member()]; await subscription(owner, 'HOST'); id = await roomOf(owner); }));
const at = (days, minutes = 0) => new Date(Date.now() + days * DAY + minutes * 60000);
const FIELDS = 'id title startsAt durationMinutes isCanceled reminded reminderCount session { id }';
const plan = (user, input = {}, sessionId = id) => run(`mutation($sessionId: ID!, $input: SessionEventInput!) { scheduleSessionEvent(sessionId: $sessionId, input: $input) { ${FIELDS} } }`, user,
  { sessionId, input: { title: 'İlk bölüm', startsAt: at(2).toISOString(), durationMinutes: 60, ...input } });
const planned = async (input, sessionId) => (await plan(owner, input, sessionId)).data.scheduleSessionEvent;
const remind = (user, eventId, on = true, accessCode = null) => run(`mutation($id: ID!, $on: Boolean!, $accessCode: String) { setSessionEventReminder(id: $id, on: $on, accessCode: $accessCode) { ${FIELDS} } }`, user, { id: eventId, on, accessCode });
const upcoming = async user => (await run('{ upcomingSessionEvents { title } }', user)).data.upcomingSessionEvents.map(event => event.title);
const told = user => Notification.find({ userId: user._id, type: 'SESSION_EVENT' }).lean();

test('planning needs the package, asking for a reminder does not', () => onSale(async () => {
  const other = await approved(), room = await roomOf(other);
  expect((await plan(other, {}, room)).code).toBe('ENTITLEMENT_REQUIRED');
  const event = await planned();
  expect((await remind(reader, event.id)).data.setSessionEventReminder).toMatchObject({ reminded: true, reminderCount: 1 });
  await remind(reader, event.id);
  expect(await SessionEventReminder.countDocuments()).toBe(1);
  const list = async user => (await run(`query($id: ID!) { sessionEvents(sessionId: $id) { ${FIELDS} } }`, user, { id })).data.sessionEvents;
  expect((await list(reader))[0].reminded).toBe(true);
  expect((await list(null))[0]).toMatchObject({ reminded: false, reminderCount: 1 });
  expect((await remind(reader, event.id, false)).data.setSessionEventReminder.reminderCount).toBe(0);
}));

test.each([
  ['the past', { startsAt: at(-1).toISOString() }], ['more than a year ahead', { startsAt: at(400).toISOString() }],
  ['too short', { durationMinutes: 5 }], ['no title', { title: '  ' }],
])('refuses %s', (_, input) => onSale(async () => { expect((await plan(owner, input)).code).toBe('BAD_USER_INPUT'); }));

test('reminders go once, an hour before, only to those who asked', () => onSale(async () => {
  const event = await planned(); await remind(reader, event.id);
  const start = new Date((await SessionEvent.findById(event.id)).startsAt).getTime();
  await sendEventReminders({ now: new Date(start - 61 * 60000) });
  expect(await told(reader)).toHaveLength(0);
  await Promise.all([sendEventReminders({ now: new Date(start - 60 * 60000) }), sendEventReminders({ now: new Date(start - 59 * 60000) })]);
  await sendEventReminders({ now: new Date(start - 30 * 60000) });
  expect(await told(reader)).toEqual([expect.objectContaining({ title: 'Oturum birazdan başlıyor' })]);
  expect(await told(owner)).toHaveLength(0);
}));

test('a moved or canceled meeting is told to those who asked and reminds at the new time', () => onSale(async () => {
  const event = await planned(); await remind(reader, event.id);
  await SessionEvent.updateOne({ _id: event.id }, { remindedAt: new Date() });
  await planned({ id: event.id, title: 'Yeni saat', startsAt: at(3).toISOString() });
  expect((await SessionEvent.findById(event.id)).remindedAt).toBeNull();
  await planned({ id: event.id, title: 'Yalnız ad', startsAt: (await SessionEvent.findById(event.id)).startsAt.toISOString() });
  expect((await told(reader)).map(item => item.title)).toEqual(['Oturumun saati değişti']);
  const cancel = () => run('mutation($id: ID!) { cancelSessionEvent(id: $id) { isCanceled } }', owner, { id: event.id });
  expect((await cancel()).data.cancelSessionEvent.isCanceled).toBe(true);
  expect((await cancel()).code).toBe('CONFLICT');
  expect((await told(reader)).map(item => item.title)).toContain('Oturum iptal edildi');
  expect((await remind(reader, event.id)).code).toBe('CONFLICT');
}));

test('the calendar shows public rooms to everyone and closed ones only to their people', () => onSale(async () => {
  const followers = await roomOf(owner, { type: 'FOLLOWERS_ONLY' }), secret = await roomOf(owner, { type: 'PRIVATE', accessCode: 'fener7' });
  await planned({ title: 'Açık' }); const special = await planned({ title: 'Takipçi' }, followers); const hidden = await planned({ title: 'Kodlu' }, secret);
  expect(await upcoming(null)).toEqual(['Açık']);
  expect(await upcoming(owner)).toHaveLength(3);
  expect((await remind(reader, special.id)).code).toBe('SESSION_FOLLOWERS_ONLY');
  expect((await remind(reader, hidden.id)).error).toBeDefined();
  expect((await remind(reader, hidden.id, true, 'fener7')).error).toBeUndefined();
  expect(await upcoming(reader)).toEqual(expect.arrayContaining(['Açık', 'Kodlu']));
  await User.updateOne({ _id: owner._id }, { $addToSet: { followers: reader._id } });
  await remind(reader, special.id);
  await User.updateOne({ _id: owner._id }, { $pull: { followers: reader._id } });
  await SessionEvent.deleteMany({ title: { $ne: 'Takipçi' } });
  await sendEventReminders({ now: at(2, -30) });
  expect(await told(reader)).toHaveLength(0);
}));

test('a closed room sends no reminder; removing the account takes the plans with it', () => onSale(async () => {
  const event = await planned(); await remind(reader, event.id);
  await Session.updateOne({ _id: id }, { isActive: false });
  await sendEventReminders({ now: at(2, -30) });
  expect(await told(reader)).toHaveLength(0);
  await eraseRoomRecords(owner._id);
  expect([await SessionEvent.countDocuments(), await SessionEventReminder.countDocuments()]).toEqual([0, 0]);
}));
