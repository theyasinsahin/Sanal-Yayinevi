import { connect, clearDatabase, closeDatabase } from './db.js';
import { member, onSale, subscription } from './subscriptionFixtures.js';
import { approved, roomOf, run } from './sessionFixtures.js';
import SessionEntry from '../src/models/sessionEntry.js';
import SessionEvent from '../src/models/sessionEvent.js';
import { sessionStats } from '../src/services/sessionHostService.js';

let owner, reader, other;
beforeAll(connect, 60000);
afterAll(closeDatabase);
afterEach(clearDatabase);
beforeEach(async () => { [owner, reader, other] = [await member(), await member(), await member()]; });
const note = (user, sessionId, input = {}) => run('mutation($sessionId: ID!, $input: SessionNoteInput!) { saveSessionNote(sessionId: $sessionId, input: $input) { id text publishedAt event { title } author { username } } }', user, { sessionId, input: { text: 'Üç bölüm konuştuk.', publish: true, ...input } });
const notes = async (user, id) => (await run('query($id: ID!) { sessionNotes(sessionId: $id) { text } }', user, { id })).data.sessionNotes.map(item => item.text);

test('numbers come from the plan and the messages, and carry no names', () => onSale(async () => {
  await subscription(owner, 'HOST'); const id = await roomOf(owner);
  const start = new Date('2026-12-20T18:00:00Z'), minute = count => new Date(start.getTime() + count * 60000);
  await SessionEvent.create([{ sessionId: id, createdBy: owner._id, title: 'Biten', startsAt: start, durationMinutes: 60 }, { sessionId: id, createdBy: owner._id, title: 'İptal', startsAt: start, durationMinutes: 90, isCanceled: true },
    { sessionId: id, createdBy: owner._id, title: 'Süren', startsAt: minute(300), durationMinutes: 60 }]);
  await SessionEntry.create([[reader, 5], [reader, 59], [other, 10], [other, 60], [owner, -30]].map(([user, at]) => ({ sessionId: id, userId: user._id, content: 'x', createdAt: minute(at) })));
  await SessionEntry.create({ sessionId: id, userId: other._id, content: 'silindi', isDeleted: true, createdAt: minute(200) });
  const stats = await sessionStats({ user: owner }, { sessionId: id }, { now: minute(310) });
  expect(stats).toMatchObject({ messages: 5, participants: 3, recentParticipants: 3, spanMinutes: 90, plannedMinutes: 60 });
  expect(stats.events.map(row => [row.event.title, row.messages, row.participants])).toEqual([['Süren', 0, 0], ['Biten', 3, 2]]);
  const answer = await run('query($id: ID!) { sessionStats(sessionId: $id) { messages firstMessageAt events { messages event { title reminderCount } } } }', owner, { id });
  expect(answer.error).toBeUndefined();
  expect((await run('query($id: ID!) { sessionStats(sessionId: $id) { messages } }', reader, { id })).code).toBe('NOT_FOUND');
}));

test('stats, notes and the archive are locked without the package', () => onSale(async () => {
  const host = await approved(), id = await roomOf(host);
  expect((await run('query($id: ID!) { sessionStats(sessionId: $id) { messages } }', host, { id })).code).toBe('ENTITLEMENT_REQUIRED');
  expect((await note(host, id)).code).toBe('ENTITLEMENT_REQUIRED');
  expect((await run('{ sessionArchive { total } }', host)).code).toBe('ENTITLEMENT_REQUIRED');
}));

test('drafts stay with those who run the room; the archive keeps closed rooms with their notes', () => onSale(async () => {
  await subscription(owner, 'HOST'); const id = await roomOf(owner);
  const draft = (await note(owner, id, { text: 'Taslak', publish: false })).data.saveSessionNote;
  expect(await notes(owner, id)).toEqual(['Taslak']);
  expect(await notes(reader, id)).toEqual([]);
  await note(owner, id, { id: draft.id, text: 'Yayında' });
  expect(await notes(null, id)).toEqual(['Yayında']);
  await run('mutation($id: ID!) { closeSession(sessionId: $id) }', owner, { id });
  await note(owner, id, { text: 'Kapandıktan sonra' });
  const { items } = (await run('{ sessionArchive { items { session { id } closedAt messages noteCount eventCount } } }', owner)).data.sessionArchive;
  expect(items).toEqual([expect.objectContaining({ session: { id }, noteCount: 2, messages: 0, eventCount: 0 })]);
  expect((await run('mutation($id: ID!) { deleteSessionNote(id: $id) }', reader, { id: draft.id })).code).toBe('NOT_FOUND');
  expect((await run('mutation($id: ID!) { deleteSessionNote(id: $id) }', owner, { id: draft.id })).data.deleteSessionNote).toBe(true);
}));
