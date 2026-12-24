import { jest } from '@jest/globals';
import { graphql } from 'graphql';
import { connect, clearDatabase, closeDatabase } from './db.js';

jest.unstable_mockModule('../src/config/smtp.js', () => ({ default: { sendMail: jest.fn() }, contactRecipient: () => 'test@example.test' }));
const { default: schema } = await import('../src/graphql/schema.js');
const { default: models } = await import('../src/models/index.js');
const { default: User } = await import('../src/models/user.js');
const { default: UserBlock } = await import('../src/models/userBlock.js');
const users = await import('../src/services/userService.js');
const { normalizeContactDetails, contactUrl } = await import('../src/utils/contactDetails.js');

const one = (kind, value) => normalizeContactDetails([{ kind, value, visibility: 'NOBODY' }])[0];

describe('normalising what people type', () => {
  test.each(['0532 123 45 67', '(0532) 123-45-67', '5321234567', '+90 532 123 45 67', '0090 532 123 45 67', '905321234567'])('Turkish number %s', value => {
    expect(one('PHONE', value).value).toBe('+905321234567');
  });
  test('foreign numbers need their country code', () => {
    expect(one('PHONE', '+49 151 23456789').value).toBe('+4915123456789');
  });
  test.each(['12345', 'beni ara', '+90 132 123 45 67', '+90532123456', '0532 123 45 67 dahili 3'])('rejects phone %s', value => {
    expect(() => one('PHONE', value)).toThrow('telefon');
  });

  test.each([
    ['INSTAGRAM', '@ayse.yazar', 'https://www.instagram.com/ayse.yazar'],
    ['INSTAGRAM', 'https://www.instagram.com/ayse.yazar/?igsh=abc', 'https://www.instagram.com/ayse.yazar'],
    ['INSTAGRAM', 'instagram.com/ayse.yazar', 'https://www.instagram.com/ayse.yazar'],
    ['X', 'https://twitter.com/ayse', 'https://x.com/ayse'],
    ['TIKTOK', 'ayse', 'https://www.tiktok.com/@ayse'],
    ['TIKTOK', 'https://www.tiktok.com/@ayse', 'https://www.tiktok.com/@ayse'],
    ['YOUTUBE', '@aysekitap', 'https://www.youtube.com/@aysekitap'],
    ['YOUTUBE', 'https://youtube.com/channel/UCabc_123-x', 'https://www.youtube.com/channel/UCabc_123-x'],
    ['FACEBOOK', 'https://m.facebook.com/profile.php?id=100001234', 'https://www.facebook.com/profile.php?id=100001234'],
    ['FACEBOOK', 'ayse.yazar', 'https://www.facebook.com/ayse.yazar'],
    ['LINKEDIN', 'ayse-yazar', 'https://www.linkedin.com/in/ayse-yazar'],
    ['LINKEDIN', 'https://tr.linkedin.com/in/ay%C5%9Fe-yazar', 'https://www.linkedin.com/in/ayşe-yazar'],
    ['THREADS', 'https://www.threads.com/@ayse', 'https://www.threads.net/@ayse'],
    ['PINTEREST', 'https://tr.pinterest.com/ayseyazar/', 'https://www.pinterest.com/ayseyazar'],
    ['LETTERBOXD', 'https://letterboxd.com/ayse_yazar/', 'https://letterboxd.com/ayse_yazar'],
    ['VSCO', 'https://vsco.co/ayse-yazar/gallery', 'https://vsco.co/ayse-yazar'],
    ['WEBSITE', 'ayseyazar.com', 'https://ayseyazar.com/'],
  ])('%s %s', (kind, value, url) => {
    const entry = one(kind, value);
    expect(contactUrl(entry)).toBe(url);
    // What is stored is shown back in the form, so saving it again must not change it.
    expect(one(kind, entry.value).value).toBe(entry.value);
  });

  test.each([
    ['INSTAGRAM', 'https://evil.example/instagram.com/ayse'],
    ['INSTAGRAM', 'https://instagram.com.evil.example/ayse'],
    ['INSTAGRAM', 'https://notinstagram.com/ayse'],
    ['INSTAGRAM', '../ayse'],
    ['X', 'javascript:alert(1)'],
    ['WEBSITE', 'javascript:alert(1)'],
    ['WEBSITE', 'https://user:pass@example.com'],
    ['WEBSITE', 'merhaba'],
  ])('rejects a disguised or unsafe link: %s %s', (kind, value) => {
    expect(() => one(kind, value)).toThrow();
  });

  test('an empty entry is dropped and a repeated one is refused', () => {
    expect(normalizeContactDetails([{ kind: 'X', value: '  ', visibility: 'EVERYONE' }])).toEqual([]);
    const entry = { kind: 'X', value: 'ayse', visibility: 'EVERYONE' };
    expect(() => normalizeContactDetails([entry, entry])).toThrow('yalnızca bir kez');
  });
});

describe('who can see it', () => {
  jest.setTimeout(30000);
  beforeAll(connect);
  afterEach(clearDatabase);
  afterAll(closeDatabase);
  const make = (username, extra = {}) => User.create({ username, fullName: username, email: `${username}@example.test`, password: 'hash', ...extra });
  const run = (source, variableValues, user) => graphql({ schema, source, variableValues, contextValue: { ...models, user } });
  const query = 'query($id: ID!) { getUserById(id: $id) { contactDetails { kind value url visibility } } }';
  const kinds = async (owner, viewer) => {
    const response = await run(query, { id: String(owner._id) }, viewer);
    expect(response.errors).toBeUndefined();
    return response.data.getUserById.contactDetails.map(entry => entry.kind);
  };
  const contactDetails = [
    { kind: 'PHONE', value: '+905321234567', visibility: 'NOBODY' },
    { kind: 'INSTAGRAM', value: 'ayse', visibility: 'FOLLOWERS' },
    { kind: 'X', value: 'ayse', visibility: 'EVERYONE' },
  ];

  test('every entry follows its own choice', async () => {
    const [follower, stranger, admin] = await Promise.all([make('takipci'), make('yabanci'), make('yonetici', { role: 'ADMIN' })]);
    const owner = await make('ayse', { followers: [follower._id], contactDetails });
    expect(await kinds(owner)).toEqual(['X']);
    expect(await kinds(owner, stranger)).toEqual(['X']);
    expect(await kinds(owner, follower)).toEqual(['INSTAGRAM', 'X']);
    expect(await kinds(owner, owner)).toEqual(['PHONE', 'INSTAGRAM', 'X']);
    expect(await kinds(owner, admin)).toEqual(['PHONE', 'INSTAGRAM', 'X']);
    const seen = await run(query, { id: String(owner._id) }, follower);
    expect(seen.data.getUserById.contactDetails[0]).toEqual({ kind: 'INSTAGRAM', value: 'ayse', url: 'https://www.instagram.com/ayse', visibility: null });
  });

  test('a private profile hides public entries from non-followers, and a blocked follower sees nothing', async () => {
    const [follower, stranger] = await Promise.all([make('takipci'), make('yabanci')]);
    const owner = await make('ayse', { followers: [follower._id], contactDetails, privacySettings: { isProfilePublic: false } });
    expect(await kinds(owner)).toEqual([]);
    expect(await kinds(owner, stranger)).toEqual([]);
    expect(await kinds(owner, follower)).toEqual(['INSTAGRAM', 'X']);
    await UserBlock.create({ blockerId: owner._id, blockedId: follower._id });
    expect(await kinds(owner, follower)).toEqual([]);
  });

  test('saving replaces the list, leaving it out keeps it, and an invalid entry saves nothing', async () => {
    const owner = await make('ayse');
    const save = 'mutation($bio: String, $username: String, $contactDetails: [ContactDetailInput!]) { updateProfile(bio: $bio, username: $username, contactDetails: $contactDetails) { username contactDetails { kind value visibility } } }';
    const saved = await run(save, { contactDetails: [{ kind: 'PHONE', value: '0532 123 45 67', visibility: 'FOLLOWERS' }] }, owner);
    expect(saved.errors).toBeUndefined();
    expect(saved.data.updateProfile.contactDetails).toEqual([{ kind: 'PHONE', value: '+905321234567', visibility: 'FOLLOWERS' }]);
    await run(save, { bio: 'Yeni' }, await User.findById(owner._id));
    expect((await User.findById(owner._id)).contactDetails).toHaveLength(1);
    const invalid = await run(save, { username: 'yeni.ad', contactDetails: [{ kind: 'PHONE', value: '123', visibility: 'NOBODY' }] }, await User.findById(owner._id));
    expect(invalid.errors[0].message).toContain('telefon');
    expect(await User.findById(owner._id)).toMatchObject({ username: 'ayse', bio: 'Yeni' });
    await run(save, { contactDetails: [] }, await User.findById(owner._id));
    expect((await User.findById(owner._id)).contactDetails).toHaveLength(0);
  });

  test('deleting the account erases the contact details', async () => {
    const owner = await make('ayse', { contactDetails });
    await users.deleteAccountCompletely(owner._id);
    expect((await User.findById(owner._id)).contactDetails).toHaveLength(0);
  });
});
