import { jest } from '@jest/globals';
import { connect, clearDatabase, closeDatabase } from './db.js';
import { member } from './subscriptionFixtures.js';
import User from '../src/models/user.js';
import AdminAudit from '../src/models/adminAudit.js';
import { setSessionHostClosed } from '../src/services/sessionAccessService.js';
import { createSession } from '../src/services/sessionService.js';
import { saveAdminRecord, getAdminRecord } from '../src/services/adminService.js';

let admin, user;
beforeAll(connect, 60000);
afterAll(closeDatabase);
afterEach(async () => { jest.restoreAllMocks(); await clearDatabase(); });
beforeEach(async () => { admin = await member({ role: 'ADMIN' }); user = await member(); });
const room = { title: 'Yazı odası', type: 'OPEN' };

test('an account from the time of approvals needs no migration, whatever was decided then', async () => {
  for (const status of ['NONE', 'PENDING', 'REJECTED']) {
    const old = await member();
    await User.collection.updateOne({ _id: old._id }, { $set: { isPremium: true, sessionCreationAccess: { status, reason: 'Eski başvuru', revision: 2 } } });
    expect((await createSession(old.id, room)).title).toBe(room.title);
  }
  await User.collection.updateOne({ _id: user._id }, { $unset: { sessionCreationAccess: 1 } });
  expect((await createSession(user.id, room)).title).toBe(room.title);
});

test('inactive and deleted accounts open no room', async () => {
  await User.updateOne({ _id: user._id }, { isActive: false });
  await expect(createSession(user.id, room)).rejects.toThrow('Giriş yapmalısınız');
  await User.updateOne({ _id: user._id }, { isActive: true, isDeleted: true });
  await expect(createSession(user.id, room)).rejects.toThrow('Giriş yapmalısınız');
});

test('closing is undone when the audit record cannot be written', async () => {
  jest.spyOn(AdminAudit, 'create').mockRejectedValue(new Error('audit'));
  await expect(setSessionHostClosed({ user: admin }, { username: user.username, closed: true, reason: 'Kural ihlali' })).rejects.toThrow('audit');
  expect((await User.findById(user._id)).sessionCreationAccess.closedAt).toBeNull();
});

test('room opening cannot be changed through generic user editing', async () => {
  const record = await getAdminRecord({ user: admin }, { resource: 'User', id: user.id });
  for (const changes of [{ 'sessionCreationAccess.closedAt': null }, { sessionCreationAccess: { closedAt: null } }, { isPremium: true }]) {
    await expect(saveAdminRecord({ user: admin }, { resource: 'User', id: user.id, revision: record.revision, changes, reason: 'Doğrudan değiştirme.' })).rejects.toThrow();
  }
});
