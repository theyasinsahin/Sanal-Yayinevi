import { jest } from '@jest/globals';
import { graphql } from 'graphql';
import schema from '../src/graphql/schema.js';
import { connect, clearDatabase, closeDatabase } from './db.js';
import User from '../src/models/user.js';
import Book from '../src/models/book.js';
import Chapter from '../src/models/chapter.js';
import Notification from '../src/models/notification.js';
import SharedHighlight from '../src/models/sharedHighlight.js';
import UserBlock from '../src/models/userBlock.js';
import * as lines from '../src/services/sharedHighlightService.js';
import * as blocks from '../src/services/userBlockService.js';
import { eraseLinkedRecords } from '../src/services/userService.js';
import { onSale, subscription } from './subscriptionFixtures.js';

jest.setTimeout(30000);
let author, me, ana, bora, outsider, book, chapter;
const content = '<p>Bir varmış bir yokmuş.</p><p>Gece <em>uzundu</em> ve kimse uyumuyordu.</p><p>Sabah oldu.</p>';
beforeAll(async () => { await connect(); await UserBlock.init(); });
afterAll(closeDatabase);
afterEach(clearDatabase);
beforeEach(async () => {
  const make = (username, extra = {}) => User.create({ username, fullName: `${username} kişisi`, email: `${username}@test.com`, password: 'hash', ...extra });
  [author, ana, bora, outsider] = await Promise.all(['yazar', 'ana', 'bora', 'dis'].map(name => make(name)));
  me = await make('ben', { following: [ana._id, bora._id] });
  book = await Book.create({ title: 'Kitap', authorId: author.id, status: 'WRITING' });
  chapter = await Chapter.create({ title: 'Bölüm', bookId: book.id, authorId: author.id, content });
});
const anchor = (extra = {}) => ({ paragraphIndex: 1, start: 5, end: 11, text: 'uzundu', prefix: 'Gece ', suffix: ' ve kimse uyumuyordu.', ...extra });
const share = (recipients = [ana], owner = me, extra = {}) => lines.createSharedHighlight(owner.id, { chapterId: chapter.id, anchor: anchor(extra), recipientIds: recipients.map(user => String(user._id)) });
const seen = viewer => lines.getSharedHighlights(chapter.id, viewer && { _id: viewer._id, id: viewer.id, role: viewer.role });
const reason = promise => promise.then(() => null, error => error.message);

describe('sharing a line', () => {
  test('the owner and the recipient see it differently, and nobody is notified', async () => {
    const created = await share([ana, bora]);
    expect(created).toMatchObject({ mine: true, anchor: { text: 'uzundu', paragraphIndex: 1, start: 5, end: 11 } });
    expect(created.recipients.map(person => person.username).sort()).toEqual(['ana', 'bora']);
    const [forAna] = await seen(ana);
    expect(forAna).toMatchObject({ mine: false, recipients: [], owner: { username: 'ben' } });
    expect(await Notification.countDocuments()).toBe(0);
    expect(await seen(outsider)).toEqual([]);
    expect(await seen(null)).toEqual([]);
  });

  test('the anchor keeps the text, its surroundings and the chapter revision', async () => {
    await share();
    const [line] = await SharedHighlight.find().lean();
    expect(line.anchor).toMatchObject({ text: 'uzundu', prefix: 'Gece ', suffix: ' ve kimse uyumuyordu.', chapterRevision: chapter.updatedAt.getTime() });
  });

  test.each([
    ['someone you do not follow', () => share([outsider]), 'Yalnızca takip ettiğiniz'],
    ['nobody', () => share([]), 'en az bir kişi'],
    ['text that is not in the chapter', () => share([ana], me, { text: 'bulutlar', end: 13 }), 'bölümde bulunamadı'],
    ['text across two paragraphs', () => share([ana], me, { text: 'oldu.\nGece', start: 0, end: 10 }), 'tek bir paragraf'],
    ['a line that is too short', () => share([ana], me, { text: 'uz', end: 7 }), 'En az 3'],
    ['a line that is too long', () => share([ana], me, { text: 'a'.repeat(501), end: 506 }), 'En fazla 500'],
    ['offsets that do not fit the text', () => share([ana], me, { end: 40 }), 'geçersiz'],
    ['an empty selection', () => share([ana], me, { start: 5, end: 5, text: '' }), 'geçersiz'],
  ])('refuses %s', async (_, attempt, message) => {
    expect(await reason(attempt())).toContain(message);
    expect(await SharedHighlight.countDocuments()).toBe(0);
  });

  test('refuses more than ten people, blocked people and chapters the person cannot read', async () => {
    expect(await reason(share(Array.from({ length: 11 }, () => ana)))).toBeNull(); // the same person eleven times is still one person
    expect(await reason(lines.createSharedHighlight(me.id, { chapterId: chapter.id, anchor: anchor({ start: 20, end: 26 }), recipientIds: Array.from({ length: 11 }, (_, index) => String(index).padStart(24, 'a')) }))).toContain('En fazla 10');
    await blocks.blockUser(me.id, bora.id);
    expect(await reason(share([bora], me, { start: 30, end: 36 }))).toContain('Yalnızca takip ettiğiniz');
    await Chapter.updateOne({ _id: chapter.id }, { isHidden: true });
    expect(await reason(share([ana], me, { start: 40, end: 46 }))).toContain('erişiminiz yok');
  });

  test('sharing the same line again adds people instead of repeating it', async () => {
    await share([ana]);
    await share([bora]);
    expect(await SharedHighlight.countDocuments()).toBe(1);
    expect((await seen(me))[0].recipients).toHaveLength(2);
    expect(await seen(bora)).toHaveLength(1);
  });

  test('one person can share at most fifty lines in a chapter', async () => {
    await SharedHighlight.insertMany(Array.from({ length: 50 }, (_, index) => ({ chapterId: chapter._id, bookId: book._id, ownerId: me._id, recipients: [ana._id],
      anchor: { paragraphIndex: 0, start: index, end: index + 3, text: 'abc', chapterRevision: 1 } })));
    expect(await reason(share([ana]))).toContain('en fazla 50');
  });
});

describe('who sees a shared line', () => {
  beforeEach(() => share([ana, bora]));

  test('a recipient can hide it for themselves only', async () => {
    const [line] = await seen(ana);
    await lines.hideSharedHighlight(ana.id, line.id);
    expect(await seen(ana)).toEqual([]);
    expect(await seen(bora)).toHaveLength(1);
    expect(await seen(me)).toHaveLength(1);
    expect(await reason(lines.hideSharedHighlight(outsider.id, line.id))).toContain('bulunamadı');
    expect(await reason(lines.hideSharedHighlight(me.id, line.id))).toContain('bulunamadı');
  });

  test('muting the sender hides all their lines, and unmuting brings them back', async () => {
    await lines.muteHighlightSender(ana.id, me.id);
    await lines.muteHighlightSender(ana.id, me.id);
    expect(await seen(ana)).toEqual([]);
    expect(await seen(bora)).toHaveLength(1);
    expect((await lines.getMutedHighlightSenders(ana.id)).map(person => person.username)).toEqual(['ben']);
    await lines.unmuteHighlightSender(ana.id, me.id);
    expect(await seen(ana)).toHaveLength(1);
    expect(await reason(lines.muteHighlightSender(ana.id, ana.id))).toContain('Kendinizi');
  });

  test('blocking in either direction hides it', async () => {
    await blocks.blockUser(ana.id, me.id);
    expect(await seen(ana)).toEqual([]);
    await blocks.unblockUser(ana.id, me.id);
    await blocks.blockUser(me.id, bora.id);
    expect(await seen(bora)).toEqual([]);
    expect(await seen(ana)).toHaveLength(1);
  });

  test('the reader switch hides friends lines but never their own', async () => {
    await User.updateOne({ _id: ana._id }, { 'privacySettings.showFriendHighlights': false });
    expect(await seen(ana)).toEqual([]);
    const own = await lines.createSharedHighlight(ana.id, { chapterId: chapter.id, anchor: anchor({ start: 5, end: 11 }), recipientIds: [] }).catch(() => null);
    expect(own).toBeNull();
    await User.updateOne({ _id: ana._id }, { following: [me._id] });
    await lines.createSharedHighlight(ana.id, { chapterId: chapter.id, anchor: anchor(), recipientIds: [String(me._id)] });
    expect((await seen(ana)).map(line => line.mine)).toEqual([true]);
  });

  test('deleted and deactivated senders disappear, and an unreadable chapter shows nothing', async () => {
    await User.updateOne({ _id: me._id }, { isActive: false });
    expect(await seen(ana)).toEqual([]);
    await User.updateOne({ _id: me._id }, { isActive: true });
    expect(await seen(ana)).toHaveLength(1);
    await Chapter.updateOne({ _id: chapter.id }, { isHidden: true });
    expect(await seen(ana)).toEqual([]);
  });

  test('only the owner can delete a line', async () => {
    const [line] = await seen(me);
    expect(await reason(lines.deleteSharedHighlight(ana.id, line.id))).toContain('bulunamadı');
    await lines.deleteSharedHighlight(me.id, line.id);
    expect(await seen(ana)).toEqual([]);
    expect(await reason(lines.deleteSharedHighlight(me.id, 'bozuk'))).toContain('Geçersiz');
  });
});

describe('through GraphQL', () => {
  const run = (source, variables, user) => graphql({ schema, source, variableValues: variables, contextValue: { user } });
  const create = `mutation($chapterId: ID!, $anchor: HighlightAnchorInput!, $recipientIds: [ID!]!) {
    createSharedHighlight(chapterId: $chapterId, anchor: $anchor, recipientIds: $recipientIds) { id mine owner { username } recipients { username } anchor { text start end chapterRevision } } }`;

  test('create, list and the reader switch work end to end', async () => {
    const made = await run(create, { chapterId: chapter.id, anchor: { paragraphIndex: 1, start: 5, end: 11, text: 'uzundu', prefix: 'Gece ', suffix: ' ve' }, recipientIds: [String(ana._id)] }, me);
    expect(made.errors).toBeUndefined();
    expect(made.data.createSharedHighlight).toMatchObject({ mine: true, recipients: [{ username: 'ana' }], anchor: { text: 'uzundu' } });
    const list = 'query($id: ID!) { getSharedHighlights(chapterId: $id) { mine owner { username } recipients { username } anchor { text } } }';
    expect((await run(list, { id: chapter.id }, ana)).data.getSharedHighlights).toEqual([{ mine: false, owner: { username: 'ben' }, recipients: [], anchor: { text: 'uzundu' } }]);
    expect((await run(list, { id: chapter.id }, null)).data.getSharedHighlights).toEqual([]);
    const setting = await run('mutation { updatePrivacySettings(privacySettings: { showFriendHighlights: false }) { privacySettings { showFriendHighlights } } }', {}, ana);
    expect(setting.errors).toBeUndefined();
    expect((await run(list, { id: chapter.id }, await User.findById(ana._id))).data.getSharedHighlights).toEqual([]);
  });

  test('guests cannot create, hide or mute', async () => {
    const guest = await run(create, { chapterId: chapter.id, anchor: { paragraphIndex: 1, start: 5, end: 11, text: 'uzundu' }, recipientIds: [String(ana._id)] }, null);
    expect(guest.errors[0].message).toContain('Giriş yapmalısınız');
    expect((await run('mutation { muteHighlightSender(userId: "' + ana.id + '") { code } }', {}, null)).errors[0].message).toContain('Giriş yapmalısınız');
  });
});

describe('the Reader package', () => {
  const create = `mutation($chapterId: ID!, $anchor: HighlightAnchorInput!, $recipientIds: [ID!]!) { createSharedHighlight(chapterId: $chapterId, anchor: $anchor, recipientIds: $recipientIds) { id mine recipients { username } } }`;
  const draw = (user, recipientIds) => graphql({ schema, source: create, variableValues: { chapterId: chapter.id, anchor: anchor(), recipientIds }, contextValue: { user } });
  const refusal = result => result.errors?.[0].extensions;

  test('drawing needs it once packages are on sale; seeing, hiding and deleting stay free', () => onSale(async () => {
    expect(refusal(await draw(me, [ana.id]))).toMatchObject({ code: 'ENTITLEMENT_REQUIRED', entitlement: 'READER_UNDERLINE', plans: ['READER', 'BUNDLE'] });
    const line = await share([ana, bora]); // drawn while it was free
    expect(await seen(ana)).toHaveLength(1);
    expect(await seen(me)).toHaveLength(1);
    await lines.hideSharedHighlight(ana.id, line.id);
    await lines.deleteSharedHighlight(me.id, line.id);
    await subscription(me, 'READER');
    expect((await draw(me, [ana.id])).data.createSharedHighlight.recipients).toEqual([{ username: 'ana' }]);
  }));

  test('a line for nobody else is part of the notebook, also before packages are on sale', async () => {
    expect((await draw(me, [ana.id])).errors).toBeUndefined();
    await SharedHighlight.deleteMany({});
    expect(refusal(await draw(me, []))).toMatchObject({ code: 'ENTITLEMENT_REQUIRED', entitlement: 'READER_QUOTE_NOTEBOOK' });
    await subscription(me, 'READER');
    expect((await draw(me, [])).data.createSharedHighlight).toMatchObject({ mine: true, recipients: [] });
    expect(await seen(ana)).toEqual([]);
    expect(await seen(author)).toEqual([]);
    // Sharing it later adds people to the same line.
    expect((await draw(me, [ana.id])).data.createSharedHighlight.recipients).toHaveLength(1);
    expect(await SharedHighlight.countDocuments()).toBe(1);
  });

  test('an account that is deleted takes only lines shown to it alone, never somebody\'s personal lines', async () => {
    await lines.createSharedHighlight(me.id, { chapterId: chapter.id, anchor: anchor(), recipientIds: [], personal: true });
    await share([ana], me, { paragraphIndex: 2 });
    await eraseLinkedRecords(ana._id);
    expect(await SharedHighlight.find().lean()).toEqual([expect.objectContaining({ recipients: [], anchor: expect.objectContaining({ paragraphIndex: 1 }) })]);
  });
});
