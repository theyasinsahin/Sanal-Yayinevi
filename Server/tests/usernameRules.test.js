import { jest } from '@jest/globals';
import { graphql } from 'graphql';
import { connect, clearDatabase, closeDatabase } from './db.js';
import schema from '../src/graphql/schema.js';
import models from '../src/models/index.js';
import User from '../src/models/user.js';
import UsernameHold from '../src/models/usernameHold.js';
import { normalizeUsername, usernameError, usernameCandidates, usernameKey, legacyUsernamePattern } from '../src/utils/usernamePolicy.js';
import { checkUsernameAvailability, changeUsername, generateAvailableUsername, requireNewUsername } from '../src/services/usernameService.js';
import { updateProfile } from '../src/services/userService.js';
import { planUsernameKeys } from '../src/scripts/backfillUsernameKeys.js';

jest.setTimeout(30000);
beforeAll(async () => { await connect(); await Promise.all([User.init(), UsernameHold.init()]); });
afterEach(clearDatabase);
afterAll(closeDatabase);
const user = (username, extra = {}) => User.create({ username, fullName: extra.fullName || username, email: `${usernameKey(username).replace(/[^a-z0-9]/g, '')}${Math.random().toString(36).slice(2, 6)}@example.test`, password: 'hash', ...extra });
const run = (source, variables, viewer) => graphql({ schema, source, variableValues: variables, contextValue: { ...models, user: viewer } });
const DAY = 86400000;
const longDate = date => date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Istanbul' });

test('names are trimmed, lower-cased and Turkish letters converted before the format rules', () => {
  expect(normalizeUsername('  Yasin.ŞAHİN ')).toBe('yasin.sahin');
  expect(normalizeUsername('Çiğdem_Öz')).toBe('cigdem_oz');
  expect(usernameError('yasin.sahin')).toBeNull();
  expect(usernameError('ab')).toMatch('3–20');
  expect(usernameError('a'.repeat(21))).toMatch('3–20');
  expect(usernameError('yasin-sahin')).toMatch('küçük harf, rakam, nokta ve alt çizgi');
  expect(usernameError('yasin sahin')).toMatch('küçük harf');
  expect(usernameError('.yasin')).toMatch('nokta ile başlayamaz');
  expect(usernameError('yasin.')).toMatch('nokta ile başlayamaz');
  expect(usernameError('yasin..sahin')).toMatch('art arda iki nokta');
  for (const reserved of ['admin', 'betik', 'be_tik', 'des.tek', 'odalar']) expect(usernameError(reserved)).toMatch('ayrılmış');
});

test('suggestions start from the full name, then adjective_noun pairs, and numbers last with at most two digits', () => {
  const candidates = usernameCandidates({ fullName: 'Yasin Şahin' }, () => 0.5);
  expect(candidates.slice(0, 3)).toEqual(['yasinsahin', 'yasin.sahin', 'yasin_sahin']);
  const pairs = candidates.filter(name => /^[a-z]+_[a-z]+$/.test(name) && name !== 'yasin_sahin');
  expect(pairs.length).toBeGreaterThan(0);
  const numbered = candidates.filter(name => /\d/.test(name));
  expect(candidates.indexOf(numbered[0])).toBeGreaterThan(candidates.indexOf(pairs[0]));
  for (const name of numbered) expect(name).toMatch(/^[a-z._]+\d{2}$/);
  for (const name of candidates) expect(usernameError(name)).toBeNull();
});

test('availability is case and Turkish-letter insensitive, explains problems and offers three free suggestions', async () => {
  await user('deniz'); await user('yasinsahin');
  expect(await checkUsernameAvailability('DENİZ')).toMatchObject({ username: 'deniz', available: false, reason: 'Bu kullanıcı adı alınmış.' });
  const taken = await checkUsernameAvailability('yasinsahin', { fullName: 'Yasin Şahin' });
  expect(taken.suggestions).toHaveLength(3);
  expect(taken.suggestions[0]).toBe('yasin.sahin');
  expect(taken.suggestions).not.toContain('yasinsahin');
  expect(await checkUsernameAvailability('ad')).toMatchObject({ available: false, reason: expect.stringMatching('3–20') });
  expect(await checkUsernameAvailability('Yeni.Okur')).toEqual({ username: 'yeni.okur', available: true, reason: null, suggestions: [] });
  // Legacy accounts saved before keys existed are matched by name.
  await User.collection.insertOne({ username: 'Legacy', fullName: 'Legacy', email: 'legacy@example.test', password: 'x' });
  expect((await checkUsernameAvailability('legacy')).available).toBe(false);
  const response = await run('query($u: String!, $n: String) { checkUsernameAvailability(username: $u, fullName: $n) { username available reason suggestions } }', { u: 'Deniz', n: 'Deniz Kaya' });
  expect(response.errors).toBeUndefined();
  expect(response.data.checkUsernameAvailability).toMatchObject({ username: 'deniz', available: false });
});

test('registration rules normalize the typed name and refuse a taken one without a raw database error', async () => {
  await user('okur');
  expect(await requireNewUsername('Yeni.Okur')).toBe('yeni.okur');
  await expect(requireNewUsername('OKUR')).rejects.toThrow('Bu kullanıcı adı alınmış.');
  await expect(requireNewUsername('yeni-okur')).rejects.toThrow('küçük harf');
});

test('Google sign-up picks a free name from the full name', async () => {
  await user('yasinsahin');
  expect(await generateAvailableUsername({ fullName: 'Yasin Şahin', email: 'ys@gmail.com' })).toBe('yasin.sahin');
  expect(usernameError(await generateAvailableUsername({ fullName: '', email: 'x@gmail.com' }))).toBeNull();
});

test('a profile name change happens at most every 30 days and holds the old name for its owner for 30 days', async () => {
  const owner = await user('eski.ad', { fullName: 'Eski Ad' });
  const other = await user('baska');
  // Holds expire by the real clock, so a fixed date here would make the test fail 30 days later.
  const now = new Date();
  await changeUsername(owner, 'Yeni.Ad', now);
  expect(await User.findById(owner._id)).toMatchObject({ username: 'yeni.ad', usernameKey: 'yeni.ad' });
  await expect(changeUsername(owner, 'ucuncu.ad', new Date(now.getTime() + 10 * DAY))).rejects.toThrow(`30 günde bir değiştirebilirsin. Bir sonraki değişiklik: ${longDate(new Date(now.getTime() + 30 * DAY))}.`);
  // Nobody else may take the given-up name while it is held.
  await expect(changeUsername(other, 'eski.ad', now)).rejects.toThrow('alınmış');
  expect((await checkUsernameAvailability('eski.ad')).available).toBe(false);
  // The owner may take it back once their next change is allowed; the hold is then released.
  await changeUsername(owner, 'eski.ad', new Date(now.getTime() + 31 * DAY));
  expect(await UsernameHold.findOne({ usernameKey: 'eski.ad' })).toBeNull();
  // An expired hold no longer blocks anyone.
  await UsernameHold.updateOne({ usernameKey: 'yeni.ad' }, { expiresAt: new Date(Date.now() - 1000) });
  await changeUsername(other, 'yeni.ad', now);
  expect((await User.findById(other._id)).username).toBe('yeni.ad');
});

test('existing names are left alone when other profile fields change, and only the owner sees the next change date', async () => {
  const legacy = await user('İpek.Yazar');
  const saved = await updateProfile(legacy, { username: 'İpek.Yazar', bio: 'Yeni biyografi' });
  expect(saved).toMatchObject({ username: 'İpek.Yazar', bio: 'Yeni biyografi' });
  expect(saved.usernameChangedAt).toBeNull();
  await changeUsername(legacy, 'ipek.yazar2');
  const fresh = await User.findById(legacy._id);
  const query = 'query($id: ID!) { getUserById(id: $id) { usernameChangeAvailableAt } }';
  expect((await run(query, { id: String(legacy._id) }, fresh)).data.getUserById.usernameChangeAvailableAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  expect((await run(query, { id: String(legacy._id) }, await user('ziyaretci'))).data.getUserById.usernameChangeAvailableAt).toBeNull();
  const mutation = await run('mutation { updateProfile(username: "Ipek-Yazar") { username } }', {}, fresh);
  expect(mutation.errors[0].message).toMatch('küçük harf');
});

test('the backfill plans keys for legacy accounts and reports collisions instead of writing them', () => {
  const plan = planUsernameKeys([
    { _id: 'a', username: 'Deniz' }, { _id: 'b', username: 'deniz' }, { _id: 'c', username: 'Şule' }, { _id: 'd', username: 'ok', usernameKey: 'ok' },
  ]);
  expect(plan.updates).toEqual([{ id: 'c', key: 'sule' }]);
  expect(plan.collisions).toEqual([{ key: 'deniz', accounts: [{ id: 'a', username: 'Deniz', hasKey: false }, { id: 'b', username: 'deniz', hasKey: false }] }]);
});

test('a legacy name with Turkish letters and no key blocks its normalized form', async () => {
  await User.collection.insertOne({ username: 'Şükrü', fullName: 'Şükrü', email: 'sukru@example.test', password: 'x' });
  await User.collection.insertOne({ username: 'IŞIK.Okur', fullName: 'Işık', email: 'isik@example.test', password: 'x' });
  expect((await checkUsernameAvailability('sukru')).available).toBe(false);
  expect((await checkUsernameAvailability('isik.okur')).available).toBe(false);
  expect((await checkUsernameAvailability('sukru2')).available).toBe(true);
});

test('the legacy pattern matches every spelling that folds into the key and escapes the rest', () => {
  const match = (key, name) => new RegExp(`^${legacyUsernamePattern(key)}$`, 'i').test(name);
  expect(match('sukru', 'Şükrü')).toBe(true);
  expect(match('isik', 'IŞIK')).toBe(true);
  expect(match('isik', 'ışık')).toBe(true);
  expect(match('sukru', 'sukruX')).toBe(false);
  expect(match('a.b', 'aXb')).toBe(false);
  expect(match('a.b', 'A.b')).toBe(true);
});
