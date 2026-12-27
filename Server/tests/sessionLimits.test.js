import { connect, clearDatabase, closeDatabase } from './db.js';
import { member, onSale, subscription } from './subscriptionFixtures.js';
import { openRoom, roomOf, run } from './sessionFixtures.js';
import AdminAudit from '../src/models/adminAudit.js';
import Session from '../src/models/session.js';
import { closeSession } from '../src/services/sessionService.js';
import { monthAfter, openingRight, sessionAllowance } from '../src/services/sessionAllowanceService.js';

beforeAll(connect, 60000);
afterAll(closeDatabase);
afterEach(clearDatabase);
const allowance = async user => (await run('{ sessionAllowance { canOpen closed unlimited types nextAt } }', user)).data.sessionAllowance;
const past = (user, createdAt, extra) => Session.create({ title: 'Eski oda', type: 'OPEN', createdBy: user._id, createdAt: new Date(createdAt), ...extra });

test('a member without a package opens one public room a month and asks nobody', () => onSale(async () => {
  const user = await member();
  expect(await allowance(user)).toEqual({ canOpen: true, closed: false, unlimited: false, types: ['OPEN'], nextAt: null });
  const locked = await openRoom(user, { type: 'FOLLOWERS_ONLY' });
  expect(locked.error.extensions).toMatchObject({ code: 'ENTITLEMENT_REQUIRED', entitlement: 'HOST_PRIVATE_ROOMS', plans: ['HOST', 'BUNDLE'] });
  expect((await openRoom(user)).error).toBeUndefined();
  const second = await openRoom(user);
  expect(second.error.extensions).toMatchObject({ code: 'ENTITLEMENT_REQUIRED', entitlement: 'HOST_MULTI_ROOMS' });
  expect(second.error.message).toContain('Ayda bir oda açabilirsin');
  expect(await allowance(user)).toMatchObject({ canOpen: false, nextAt: expect.anything() });
}));

test('the limit holds before packages are sold too; the room types stay open until then', async () => {
  const user = await member();
  expect(await allowance(user)).toMatchObject({ canOpen: true, unlimited: false, types: ['OPEN', 'FOLLOWERS_ONLY', 'PRIVATE'] });
  expect((await openRoom(user, { type: 'PRIVATE', accessCode: 'fener7' })).error).toBeUndefined();
  expect((await openRoom(user)).code).toBe('ENTITLEMENT_REQUIRED');
});

test('closing or deleting the room does not end the wait', () => onSale(async () => {
  const user = await member(), id = await roomOf(user);
  await closeSession(id, user._id);
  expect((await openRoom(user)).code).toBe('ENTITLEMENT_REQUIRED');
  await Session.updateOne({ _id: id }, { isDeleted: true, deletedAt: new Date() });
  expect((await openRoom(user)).code).toBe('ENTITLEMENT_REQUIRED');
  expect(await allowance(user)).toMatchObject({ canOpen: false, nextAt: expect.anything() });
}));

test('the wait is a full month from the moment the last room was opened, not until the first of the month', () => onSale(async () => {
  const user = await member();
  await past(user, '2026-11-02T10:00:00Z');
  await past(user, '2026-12-30T10:00:00Z', { isDeleted: true, isActive: false });
  await expect(openingRight(user._id, 'OPEN', { now: new Date('2027-01-01T10:00:00Z') })).rejects.toThrow(/30 Ocak.*13:00/);
  await expect(openingRight(user._id, 'OPEN', { now: new Date('2027-01-30T09:59:59Z') })).rejects.toThrow('Ayda bir oda');
  expect(await openingRight(user._id, 'OPEN', { now: new Date('2027-01-30T10:00:00Z') })).toMatchObject({ freeAfter: expect.any(String) });
  expect((await sessionAllowance({ user }, { now: new Date('2027-01-05T00:00:00Z') })).nextAt).toEqual(new Date('2027-01-30T10:00:00Z'));
  expect(await sessionAllowance({ user }, { now: new Date('2027-01-30T10:00:00Z') })).toMatchObject({ canOpen: true, nextAt: null });
}));

test.each([
  ['2027-01-31T10:00:00Z', '2027-02-28T10:00:00Z'], ['2028-01-31T10:00:00Z', '2028-02-29T10:00:00Z'],
  ['2026-12-15T22:30:00Z', '2027-01-15T22:30:00Z'],
  ['2027-01-30T21:30:00Z', '2027-02-27T21:30:00Z'], // 31 January 00:30 in Istanbul
])('a month after %s is %s', (from, to) => expect(monthAfter(from)).toEqual(new Date(to)));

test('requests sent at once open one room, the first time and later', () => onSale(async () => {
  for (const user of [await member(), await member()]) {
    if (await Session.countDocuments()) await past(user, '2026-01-05T10:00:00Z');
    const results = await Promise.all([openRoom(user), openRoom(user), openRoom(user)]);
    expect(results.map(result => result.code).filter(Boolean)).toEqual(['ENTITLEMENT_REQUIRED', 'ENTITLEMENT_REQUIRED']);
    expect(await Session.countDocuments({ createdBy: user._id, title: { $ne: 'Eski oda' } })).toBe(1);
  }
}));

test('the package opens any number of rooms of any type; when it ends the wait counts from the last room', () => onSale(async () => {
  const user = await member(), paid = await subscription(user, 'HOST');
  for (const input of [{}, {}, { type: 'FOLLOWERS_ONLY' }, { type: 'PRIVATE', accessCode: 'fener7' }]) expect((await openRoom(user, input)).error).toBeUndefined();
  expect(await allowance(user)).toEqual({ canOpen: true, closed: false, unlimited: true, types: ['OPEN', 'FOLLOWERS_ONLY', 'PRIVATE'], nextAt: null });
  await paid.deleteOne();
  expect((await openRoom(user)).code).toBe('ENTITLEMENT_REQUIRED');
}));

test('a beta reader room does not use the monthly room', () => onSale(async () => {
  const user = await member();
  await past(user, new Date(), { type: 'PRIVATE', purpose: 'BETA' });
  expect((await openRoom(user)).error).toBeUndefined();
}));

test('an administrator can close room opening for a member, with or without the package', () => onSale(async () => {
  const admin = await member({ role: 'ADMIN' }), user = await member(); await subscription(user, 'HOST');
  const close = (actor, closed) => run('mutation($username: String!, $closed: Boolean!) { setSessionHostClosed(username: $username, closed: $closed, reason: "Kural ihlali") { closedAt } }', actor, { username: user.username, closed });
  expect((await close(user, true)).error).toBeDefined();
  expect((await close(admin, true)).data.setSessionHostClosed.closedAt).toEqual(expect.any(String));
  expect((await openRoom(user)).code).toBe('FORBIDDEN');
  expect(await allowance(user)).toMatchObject({ canOpen: false, closed: true });
  expect((await run('{ closedSessionHosts { user { username } } }', user)).error).toBeDefined();
  expect((await run('{ closedSessionHosts { user { username } } }', admin)).data.closedSessionHosts).toHaveLength(1);
  await close(admin, false);
  expect((await openRoom(user)).error).toBeUndefined();
  expect(await AdminAudit.distinct('action')).toEqual(['SESSION_HOST_CLOSE', 'SESSION_HOST_REOPEN']);
}));
