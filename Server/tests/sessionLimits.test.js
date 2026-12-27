import { connect, clearDatabase, closeDatabase } from './db.js';
import { member, onSale, subscription } from './subscriptionFixtures.js';
import { approved, openRoom, run } from './sessionFixtures.js';
import AdminAudit from '../src/models/adminAudit.js';
import Session from '../src/models/session.js';
import { openingRight, sessionAllowance } from '../src/services/sessionAllowanceService.js';

beforeAll(connect, 60000);
afterAll(closeDatabase);
afterEach(clearDatabase);
const allowance = async user => (await run('{ sessionAllowance { canOpen needsApproval closed unlimited types nextAt } }', user)).data.sessionAllowance;

test('without the package an approved member opens one public room a month', () => onSale(async () => {
  const user = await approved();
  expect(await allowance(user)).toEqual({ canOpen: true, needsApproval: false, closed: false, unlimited: false, types: ['OPEN'], nextAt: null });
  const locked = await openRoom(user, { type: 'FOLLOWERS_ONLY' });
  expect(locked.error.extensions).toMatchObject({ code: 'ENTITLEMENT_REQUIRED', entitlement: 'HOST_PRIVATE_ROOMS', plans: ['HOST', 'BUNDLE'] });
  expect((await openRoom(user)).error).toBeUndefined();
  const second = await openRoom(user);
  expect(second.error.extensions).toMatchObject({ code: 'ENTITLEMENT_REQUIRED', entitlement: 'HOST_MULTI_ROOMS' });
  expect(second.error.message).toContain('Bu ayki oda hakkını kullandın');
  expect(await allowance(user)).toMatchObject({ canOpen: false, nextAt: expect.anything() });
}));

test('a deleted room does not give the month back; the month turns at midnight in Istanbul', () => onSale(async () => {
  const user = await approved();
  // 31 December 23:59 and 1 January 00:00 in Istanbul are 20:59 and 21:00 UTC.
  await Session.create({ title: 'Aralık', type: 'OPEN', createdBy: user._id, isDeleted: true, isActive: false, createdAt: new Date('2026-12-02T10:00:00Z') });
  await expect(openingRight(user._id, 'OPEN', { now: new Date('2026-12-31T20:59:00Z') })).rejects.toThrow('Bu ayki oda hakkını kullandın');
  expect(await openingRight(user._id, 'OPEN', { now: new Date('2026-12-31T21:00:00Z') })).toMatchObject({ freeMonth: '2027-01' });
  expect((await sessionAllowance({ user }, { now: new Date('2026-12-20T00:00:00Z') })).nextAt).toEqual(new Date('2026-12-31T21:00:00Z'));
}));

test('two requests at once use one monthly right', () => onSale(async () => {
  const user = await approved();
  const results = await Promise.all([openRoom(user), openRoom(user), openRoom(user)]);
  expect(results.map(result => result.code).filter(Boolean)).toEqual(['ENTITLEMENT_REQUIRED', 'ENTITLEMENT_REQUIRED']);
  expect(await Session.countDocuments()).toBe(1);
}));

test('the package needs no approval and opens any number of rooms of any type', () => onSale(async () => {
  const user = await member();
  expect((await openRoom(user)).error.message).toContain('yönetici onaylı');
  expect(await allowance(user)).toMatchObject({ canOpen: false, needsApproval: true });
  await subscription(user, 'HOST');
  for (const input of [{}, {}, { type: 'FOLLOWERS_ONLY' }, { type: 'PRIVATE', accessCode: 'fener7' }]) expect((await openRoom(user, input)).error).toBeUndefined();
  expect(await allowance(user)).toEqual({ canOpen: true, needsApproval: false, closed: false, unlimited: true, types: ['OPEN', 'FOLLOWERS_ONLY', 'PRIVATE'], nextAt: null });
}));

test('before packages are sold an approved member opens rooms as today', async () => {
  const user = await approved();
  for (const input of [{}, {}, { type: 'PRIVATE', accessCode: 'fener7' }]) expect((await openRoom(user, input)).error).toBeUndefined();
});

test('an administrator can close room opening for a member with the package', () => onSale(async () => {
  const admin = await member({ role: 'ADMIN' }), user = await member(); await subscription(user, 'HOST');
  const close = (actor, closed) => run('mutation($username: String!, $closed: Boolean!) { setSessionHostClosed(username: $username, closed: $closed, reason: "Kural ihlali") { closedAt } }', actor, { username: user.username, closed });
  expect((await close(user, true)).error).toBeDefined();
  expect((await close(admin, true)).data.setSessionHostClosed.closedAt).toEqual(expect.any(String));
  expect((await openRoom(user)).code).toBe('FORBIDDEN');
  expect(await allowance(user)).toMatchObject({ canOpen: false, closed: true, needsApproval: false });
  expect((await run('{ closedSessionHosts { user { username } } }', admin)).data.closedSessionHosts).toHaveLength(1);
  await close(admin, false);
  expect((await openRoom(user)).error).toBeUndefined();
  expect(await AdminAudit.distinct('action')).toEqual(['SESSION_HOST_CLOSE', 'SESSION_HOST_REOPEN']);
}));
