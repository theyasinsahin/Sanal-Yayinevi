import { connect, clearDatabase, closeDatabase } from './db.js';
import { member, onSale, subscription } from './subscriptionFixtures.js';
import { approved, roomOf, run } from './sessionFixtures.js';
import ModerationCase from '../src/models/moderationCase.js';

beforeAll(connect, 60000);
afterAll(closeDatabase);
afterEach(clearDatabase);
const page = (user, sessionId, input = {}) => run('mutation($sessionId: ID!, $input: SessionPageInput!) { updateSessionPage(sessionId: $sessionId, input: $input) { title description rules } }', user,
  { sessionId, input: { title: 'Yeni ad', description: 'a'.repeat(1500), rules: 'Saygılı ol.', ...input } });

test('the page needs the package; every visitor reads it', () => onSale(async () => {
  const owner = await approved(), id = await roomOf(owner);
  expect((await page(owner, id)).code).toBe('ENTITLEMENT_REQUIRED');
  await subscription(owner, 'HOST');
  expect((await page(owner, id)).data.updateSessionPage.rules).toBe('Saygılı ol.');
  expect((await run('query($id: ID!) { getSession(sessionId: $id) { title rules viewerRole } }', null, { id })).data.getSession).toEqual({ title: 'Yeni ad', rules: 'Saygılı ol.', viewerRole: null });
  expect((await page(await member(), id)).code).toBe('NOT_FOUND');
  expect((await page(owner, id, { title: ' ' })).code).toBe('BAD_USER_INPUT');
}));

test('the text of a public room is checked, that of a private one is not', () => onSale(async () => {
  const owner = await member(); await subscription(owner, 'HOST');
  const open = await roomOf(owner), closed = await roomOf(owner, { type: 'PRIVATE', accessCode: 'fener7' });
  const phone = { rules: 'Beni ara: 0532 123 45 67' };
  expect((await page(owner, open, phone)).code).toBe('PERSONAL_INFO_CONFIRM');
  expect((await page(owner, open, { ...phone, maskPersonalInfo: true })).data.updateSessionPage.rules).not.toContain('123');
  expect((await page(owner, closed, phone)).data.updateSessionPage.rules).toContain('123');
  expect(await ModerationCase.countDocuments()).toBe(0);
}));

test('opening a room still takes a short description', async () => {
  const owner = await approved();
  await expect(roomOf(owner, { description: 'a'.repeat(501) })).rejects.toThrow('en çok 500');
});
