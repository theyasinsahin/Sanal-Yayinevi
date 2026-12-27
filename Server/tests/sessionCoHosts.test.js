import { connect, clearDatabase, closeDatabase } from './db.js';
import { member, onSale, subscription } from './subscriptionFixtures.js';
import { roomOf, run, write } from './sessionFixtures.js';
import Notification from '../src/models/notification.js';
import Session from '../src/models/session.js';
import SessionEntry from '../src/models/sessionEntry.js';
import Subscription from '../src/models/subscription.js';
import UserBlock from '../src/models/userBlock.js';
import { eraseRoomRecords } from '../src/services/sessionHostService.js';

let owner, helper, reader;
beforeAll(connect, 60000);
afterAll(closeDatabase);
afterEach(clearDatabase);
beforeEach(async () => { [owner, helper, reader] = [await member(), await member(), await member()]; });
const setHosts = (user, sessionId, people) => run('mutation($sessionId: ID!, $usernames: [String!]!) { setSessionCoHosts(sessionId: $sessionId, usernames: $usernames) { coHosts { username } } }', user, { sessionId, usernames: people.map(person => person.username ?? person) });
const remove = (user, entryId) => run('mutation($entryId: ID!) { deleteSessionEntry(entryId: $entryId) }', user, { entryId });

test('a co-host runs the content, not the room', () => onSale(async () => {
  await subscription(owner, 'HOST');
  const id = await roomOf(owner, { type: 'PRIVATE', accessCode: 'fener7' });
  expect((await setHosts(owner, id, [helper])).data.setSessionCoHosts.coHosts).toEqual([{ username: helper.username }]);
  expect(await Notification.countDocuments({ userId: helper._id, type: 'SESSION_COHOST' })).toBe(1);
  // They enter and write without the code.
  expect((await write(helper, id)).error).toBeUndefined();
  expect((await run('query($id: ID!) { getSession(sessionId: $id) { viewerRole } getSessionEntries(sessionId: $id) { content } }', helper, { id })).data).toEqual({ getSession: { viewerRole: 'COHOST' }, getSessionEntries: [{ content: 'Merhaba' }] });
  const [mine, theirs] = await SessionEntry.create([{ sessionId: id, userId: owner._id, content: 'Sahibi' }, { sessionId: id, userId: reader._id, content: 'Okur' }]);
  expect((await remove(helper, theirs.id)).data.deleteSessionEntry).toBe(true);
  expect(String((await SessionEntry.findById(theirs._id)).removedBy)).toBe(helper.id);
  expect((await remove(helper, mine.id)).error).toBeDefined();
  expect((await setHosts(helper, id, [reader])).code).toBe('FORBIDDEN');
  expect((await run('mutation($id: ID!) { closeSession(sessionId: $id) }', helper, { id })).error).toBeDefined();
  expect((await Session.findById(id)).isActive).toBe(true);
  expect((await run('mutation($id: ID!) { leaveSessionCoHosts(sessionId: $id) }', helper, { id })).data.leaveSessionCoHosts).toBe(true);
  expect((await write(helper, id)).error).toBeDefined();
}));

test('at most three, real people, never somebody who blocked the owner', () => onSale(async () => {
  expect((await setHosts(owner, String(owner._id), [helper])).code).toBe('NOT_FOUND');
  await subscription(owner, 'HOST'); const id = await roomOf(owner);
  expect((await setHosts(owner, id, ['a1', 'b1', 'c1', 'd1'])).error.message).toContain('en çok 3');
  await UserBlock.create({ blockerId: helper._id, blockedId: owner._id });
  const messages = [];
  for (const person of [helper, owner]) messages.push((await setHosts(owner, id, [person])).error.message.replace(person.username, 'x'));
  messages.push((await setHosts(owner, id, ['yokboylebiri'])).error.message.replace('yokboylebiri', 'x'));
  expect(new Set(messages).size).toBe(1);
  expect((await setHosts(reader, id, [reader])).code).toBe('NOT_FOUND');
}));

test('the package is the owner’s: when it ends the list cannot be changed and a co-host sees no package card', () => onSale(async () => {
  await subscription(owner, 'HOST'); const id = await roomOf(owner); await setHosts(owner, id, [helper]);
  await Subscription.updateMany({}, { status: 'EXPIRED', open: false });
  expect((await setHosts(owner, id, [])).code).toBe('ENTITLEMENT_REQUIRED');
  expect((await run('query($id: ID!) { sessionStats(sessionId: $id) { messages } }', helper, { id })).code).toBe('FORBIDDEN');
  // Nothing that exists is taken away.
  expect((await Session.findById(id)).coHostIds).toHaveLength(1);
  await eraseRoomRecords(helper._id);
  expect((await Session.findById(id)).coHostIds).toHaveLength(0);
}));
