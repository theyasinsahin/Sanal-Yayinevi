import { jest } from '@jest/globals';
import { connect, clearDatabase, closeDatabase } from './db.js';

const sendMail = jest.fn(async message => ({ accepted: [message.to] }));
jest.unstable_mockModule('../src/config/smtp.js', () => ({ default: { sendMail }, contactRecipient: () => 'x@example.test' }));
const { member } = await import('./subscriptionFixtures.js');
const { adult, code, DAY, finishedBook, ok, openPublishing, partner, run } = await import('./publishingFixtures.js');
const { default: ModerationCase } = await import('../src/models/moderationCase.js');
const { default: Notification } = await import('../src/models/notification.js');
const { default: OfferMessage } = await import('../src/models/offerMessage.js');
const { default: PublisherOffer } = await import('../src/models/publisherOffer.js');
const { default: User } = await import('../src/models/user.js');
const { expireOffers } = await import('../src/services/publisherOfferService.js');
const { eraseOldOffers } = await import('../src/services/offerRetention.js');
const { eraseLinkedRecords } = await import('../src/services/userService.js');

let restore, author, work, house, editor;
beforeAll(async () => { restore = openPublishing(); await connect(); await PublisherOffer.init(); }, 60000);
afterAll(async () => { restore(); await closeDatabase(); });
afterEach(async () => { sendMail.mockClear(); await clearDatabase(); });
// The author has no package at all: receiving offers is free.
beforeEach(async () => { author = await adult(); work = await finishedBook(author); ({ publisher: house, user: editor } = await partner()); });

const terms = { royaltyPercent: 12.5, advance: true, printRun: 1000, rightsYears: 5, ebookRights: false, notes: 'Kapak bizden.' };
const send = (user = editor, extra = {}, book = work.book) => run('mutation($b: ID!, $d: DealType!, $t: OfferTermsInput!, $v: Int!) { sendPublisherOffer(bookId: $b, dealType: $d, terms: $t, validDays: $v) { id status terms { royaltyPercent notes } } }', user, { b: book.id, d: 'TRADITIONAL', t: terms, v: 14, ...extra });
const start = async () => (await ok(send())).sendPublisherOffer.id;
const VIEW = '{ status open contact { email phone } }';
const open = (user, id) => run(`mutation { openPublisherOffer(id: "${id}") { status publisher { name } terms { notes } } }`, user);
const answer = (user, id, accept, extra = '') => run(`mutation { respondToOffer(id: "${id}", accept: ${accept}${extra}) ${VIEW} }`, user);
const withdraw = (user, id) => run(`mutation { withdrawOffer(id: "${id}") ${VIEW} }`, user);
const write = (user, id, text = 'Merhaba') => run('mutation($id: ID!, $t: String!) { sendOfferMessage(parentType: OFFER, parentId: $id, text: $t) { side } }', user, { id, t: text });
const pass = id => PublisherOffer.updateOne({ _id: id }, { validUntil: new Date(Date.now() - 1000) });

test('an offer reaches the author in the app and by e-mail, without a package', async () => {
  const id = await start();
  expect(await Notification.findOne({ userId: author._id, type: 'OFFER_UPDATE' })).toMatchObject({ meta: { offerId: id, bookId: work.book.id } });
  expect(sendMail).toHaveBeenCalledTimes(1);
  expect(sendMail.mock.calls[0][0]).toMatchObject({ to: author.email }); expect(sendMail.mock.calls[0][0].text).toContain('bağlayıcı değildir');
  expect((await ok(open(author, id))).openPublisherOffer).toEqual({ status: 'VIEWED', publisher: { name: house.name }, terms: { notes: 'Kapak bizden.' } });
  expect((await ok(run('{ myPublisherOffers { total items { id status } } }', author))).myPublisherOffers).toEqual({ total: 1, items: [{ id, status: 'VIEWED' }] });
});

test('notification settings are kept apart: no e-mail, or no notice', async () => {
  await User.updateOne({ _id: author._id }, { 'notificationSettings.emailOffers': false, 'notificationSettings.publishingOffer': false });
  await start(); expect(sendMail).not.toHaveBeenCalled(); expect(await Notification.countDocuments({ userId: author._id })).toBe(0);
});

test('one open offer per publisher and book, also at the same moment; another publisher may offer too', async () => {
  const results = await Promise.all([send(), send()]);
  expect(results.map(code).filter(Boolean)).toEqual(['CONFLICT']);
  await ok(send((await partner()).user));
  await ok(withdraw(editor, (await PublisherOffer.findOne({ publisherId: house._id })).id)); await ok(send());
});

test('nothing can be sent to an author who does not want offers', async () => {
  // The author's own switch in the settings.
  await ok(run('mutation { updateAuthorSettings(authorSettings: { publishingVisible: false }) { id } }', author)); expect(code(await send())).toBe('OFFERS_CLOSED');
  await User.updateOne({ _id: author._id }, { 'authorSettings.publishingVisible': true, birthDate: `${new Date().getFullYear() - 15}-01-01` }); expect(code(await send())).toBe('OFFERS_CLOSED');
  await User.updateOne({ _id: author._id }, { birthDate: '1990-01-01' });
  const block = blocked => run(`mutation { blockPublisher(publisherId: "${house.id}", blocked: ${blocked}) }`, author);
  await ok(block(true)); await ok(block(true)); expect(code(await send())).toBe('OFFERS_CLOSED');
  expect((await ok(run('{ blockedPublishers { name } }', author))).blockedPublishers).toEqual([{ name: house.name }]);
  await ok(block(false)); await ok(send());
});

test('only finished public books without a rights problem, and only sensible terms', async () => {
  expect(code(await send(editor, {}, (await finishedBook(author, { writingStatus: 'WRITING', status: 'WRITING' })).book))).toBe('NOT_FOUND');
  const troubled = (await finishedBook(author)).book;
  await ModerationCase.create({ targetType: 'BOOK', targetId: troubled._id, source: 'USER_REPORT', decision: 'ALLOW', contentHash: 'x', state: 'RESOLVED', resolution: 'REMOVED' });
  expect(code(await send(editor, {}, troubled))).toBe('NOT_FOUND');
  for (const extra of [{ v: 1 }, { v: 400 }, { t: { ...terms, royaltyPercent: 120 } }, { t: { ...terms, printRun: 0 } }, { t: { ...terms, rightsYears: 99 } }]) expect((await send(editor, extra)).errors).toBeDefined();
  expect(code(await send(editor, { t: { ...terms, notes: 'orospu çocuğu' } }))).toBe('CONTENT_BLOCKED');
  expect(await PublisherOffer.countDocuments()).toBe(0);
});

test('accepting opens the talk and only the talk; contact details are the author’s choice', async () => {
  const id = await start();
  expect(code(await write(editor, id))).toBe('CONFLICT');
  expect((await ok(answer(author, id, true))).respondToOffer).toEqual({ status: 'ACCEPTED_FOR_TALKS', open: true, contact: null });
  await ok(write(editor, id)); expect(code(await write(author, id, 'Numaram 0532 123 45 67'))).toBe('CONTACT_IN_MESSAGE');
  await ok(run(`mutation { shareOfferContact(parentType: OFFER, parentId: "${id}", phone: "0532 123 45 67") { phone } }`, author));
  await ok(write(author, id, 'Numaram 0532 123 45 67'));
  expect((await ok(run(`{ sentPublisherOffer(id: "${id}") ${VIEW} }`, editor))).sentPublisherOffer.contact).toEqual({ email: '', phone: '0532 123 45 67' });
  expect(code(await withdraw(editor, id))).toBe('CONFLICT'); expect(code(await answer(author, id, false))).toBe('CONFLICT');
  await ok(run(`mutation { closeOfferTalk(id: "${id}") }`, author)); expect(code(await write(editor, id))).toBe('CONFLICT');
  await ok(send());
});

test('contact details can be given together with the yes', async () => {
  const id = await start();
  expect((await ok(answer(author, id, true, ', email: "yazar@iletisim.test"'))).respondToOffer.contact).toEqual({ email: 'yazar@iletisim.test', phone: '' });
});

test('a declined or withdrawn offer is over', async () => {
  const first = await start(); expect((await ok(answer(author, first, false, ', message: "Teşekkürler"'))).respondToOffer).toMatchObject({ status: 'DECLINED', open: false });
  const second = await start(); await ok(withdraw(editor, second));
  for (const id of [first, second]) { expect(code(await answer(author, id, true))).toBe('CONFLICT'); expect(code(await withdraw(editor, id))).toBe('CONFLICT'); }
});

test('when the author accepts while the publisher withdraws, one of them wins', async () => {
  const id = await start(), results = await Promise.all([answer(author, id, true), withdraw(editor, id)]);
  expect(results.map(code).filter(Boolean)).toEqual(['CONFLICT']);
  expect(['ACCEPTED_FOR_TALKS', 'WITHDRAWN']).toContain((await PublisherOffer.findById(id)).status);
});

test('after its date an offer cannot be accepted, even before the job has run', async () => {
  const id = await start(); await pass(id);
  expect(code(await answer(author, id, true))).toBe('CONFLICT');
  expect((await ok(open(author, id))).openPublisherOffer.status).toBe('EXPIRED');
  expect((await ok(run('{ sentPublisherOffers(status: EXPIRED) { total } a: sentPublisherOffers(status: SENT) { total } }', editor)))).toEqual({ sentPublisherOffers: { total: 1 }, a: { total: 0 } });
  expect(await expireOffers()).toBe(1); expect(await expireOffers()).toBe(0);
  expect(await PublisherOffer.findById(id)).toMatchObject({ status: 'EXPIRED', open: false });
  await pass(await start()); await start(); // A new one does not wait for the job either.
});

test('each side does its own steps, and nobody else finds the offer', async () => {
  const id = await start(), other = (await partner()).user, admin = await member({ role: 'ADMIN' });
  expect(code(await answer(editor, id, true))).toBe('FORBIDDEN'); expect(code(await withdraw(author, id))).toBe('FORBIDDEN');
  for (const user of [other, admin, await adult()]) { expect(code(await open(user, id))).toBe('NOT_FOUND'); expect(code(await withdraw(user, id))).toBe('NOT_FOUND'); }
  expect((await ok(run('{ adminPublisherOffers { items { bookTitle publisherName authorUsername status } } }', admin))).adminPublisherOffers.items).toEqual([{ bookTitle: 'Fener', publisherName: house.name, authorUsername: author.username, status: 'SENT' }]);
  expect(code(await run('{ adminPublisherOffers { total } }', editor))).toBe('FORBIDDEN');
});

test('a publisher cannot send more than twenty offers a day', async () => {
  for (let index = 0; index < 20; index++) await ok(send(editor, {}, (await finishedBook(author)).book));
  expect(code(await send())).toBe('RATE_LIMITED');
});

test('the personal part goes with the account and after 24 months', async () => {
  const id = await start(); await ok(answer(author, id, true, ', email: "yazar@iletisim.test"')); await ok(write(author, id));
  await eraseLinkedRecords(author._id);
  const row = await PublisherOffer.findById(id).lean();
  expect(row).toMatchObject({ status: 'ACCEPTED_FOR_TALKS', open: false }); for (const field of ['authorId', 'bookTitle', 'contactShare']) expect(row[field]).toBeUndefined(); expect(row.terms.notes).toBeUndefined();
  expect(await OfferMessage.countDocuments()).toBe(0);
  const second = await adult(), later = (await finishedBook(second)).book, next = (await ok(send(editor, {}, later))).sendPublisherOffer.id; await ok(withdraw(editor, next));
  expect(await eraseOldOffers()).toBe(0); expect(await eraseOldOffers({ now: new Date(Date.now() + 740 * DAY) })).toBe(1);
  expect((await PublisherOffer.findById(next).lean()).bookTitle).toBeUndefined();
});
