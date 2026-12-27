import { connect, clearDatabase, closeDatabase } from './db.js';
import { member } from './subscriptionFixtures.js';
import { adult, code, DAY, finishedBook, interested, ok, openPublishing, partner, run, send, specs, writer } from './publishingFixtures.js';
import Chapter from '../src/models/chapter.js';
import ContentReport from '../src/models/contentReport.js';
import ModerationCase from '../src/models/moderationCase.js';
import Notification from '../src/models/notification.js';
import OfferMessage from '../src/models/offerMessage.js';
import OfferRequest from '../src/models/offerRequest.js';
import Publisher from '../src/models/publisher.js';
import PublisherPriceTable from '../src/models/publisherPriceTable.js';
import { eraseOldOffers } from '../src/services/offerRetention.js';
import { eraseLinkedRecords } from '../src/services/userService.js';

let restore, author, work, house, editor;
beforeAll(async () => { restore = openPublishing(); await connect(); await OfferRequest.init(); }, 60000);
afterAll(async () => { restore(); await closeDatabase(); });
afterEach(clearDatabase);
beforeEach(async () => { author = await writer(); work = await finishedBook(author); ({ publisher: house, user: editor } = await partner()); await interested(work.book, 100); });

const VIEW = 'id status open bookTitle respondBy contact { email phone } statusHistory { status by } dossier { title sampleChapters { title text } readerCount completionRate interestCount }';
const start = async () => (await ok(send(author, work, house))).sendOfferRequest.id;
const act = (field, user, id, extra = '', selection = `{ ${VIEW} }`) => run(`mutation { ${field}(id: "${id}"${extra}) ${selection} }`, user);
const open = (user, id) => act('openPublisherRequest', user, id);
const share = (user, id) => run('mutation($id: ID!) { shareOfferContact(parentType: REQUEST, parentId: $id, email: "yazar@iletisim.test") { email phone } }', user, { id });
const decline = (user, id) => act('declineOfferRequest', user, id, ', message: "Bu türde yayımlamıyoruz."');
const close = (user, id) => act('closeOfferRequest', user, id, '', '');
const write = (user, id, text = 'Merhaba') => run('mutation($id: ID!, $text: String!) { sendOfferMessage(parentType: REQUEST, parentId: $id, text: $text) { side mine text } }', user, { id, text });
const status = async id => (await OfferRequest.findById(id)).status;

test('a request copies the dossier, the estimate and the consent, and tells every member', async () => {
  const id = await start(), stored = await OfferRequest.findById(id).lean();
  expect(stored).toMatchObject({ status: 'SENT', open: true, specs: specs(), estimateSnapshot: { priceTableVersion: 1, totalMinor: 4500000 }, consent: { version: 'taslak-2026-12-27' } });
  expect(stored.consent.at).toBeInstanceOf(Date);
  expect(stored.dossierSnapshot).toMatchObject({ title: 'Fener', summary: 'Bir deniz feneri.', chapterCount: 2, interestCount: 100, sampleChapters: [{ title: 'Bölüm 1', text: 'Birinci bölümün metni burada.' }] });
  expect(await OfferMessage.countDocuments({ parentId: id, side: 'AUTHOR' })).toBe(1);
  expect(await Notification.countDocuments({ userId: editor._id, type: 'OFFER_REQUEST' })).toBe(1);
  // Later edits of the book do not reach what was sent.
  await Chapter.updateMany({}, { content: '<p>Değişti</p>' });
  expect((await ok(open(editor, id))).openPublisherRequest.dossier.sampleChapters[0].text).toBe('Birinci bölümün metni burada.');
});

test('below the threshold, unfinished or with a rights problem, nothing is sent', async () => {
  const strict = (await partner({ interestThreshold: 101 })).publisher;
  expect(code(await send(author, work, strict))).toBe('BELOW_THRESHOLD');
  const unfinished = await finishedBook(author, { writingStatus: 'WRITING', status: 'WRITING' }); await interested(unfinished.book, 100);
  expect(code(await send(author, unfinished, house))).toBe('BOOK_NOT_READY');
  const target = { targetType: 'CHAPTER', targetId: work.chapters[1]._id };
  const complaint = await ModerationCase.create({ ...target, source: 'USER_REPORT', decision: 'ALLOW', contentHash: 'x' });
  await ContentReport.create({ ...target, reporterId: editor._id, reason: 'COPYRIGHT', caseId: complaint._id });
  expect(code(await send(author, work, house))).toBe('BOOK_NOT_READY');
  // A complaint that turned out to be unfounded no longer stands in the way; a removal does.
  await ModerationCase.updateOne({ _id: complaint._id }, { state: 'RESOLVED', resolution: 'REMOVED' });
  expect(code(await send(author, work, house))).toBe('BOOK_NOT_READY');
  await ModerationCase.updateOne({ _id: complaint._id }, { resolution: 'APPROVED' });
  await ok(send(author, work, house));
});

test('reports for other reasons do not block a book', async () => {
  await ContentReport.create({ targetType: 'BOOK', targetId: work.book._id, reporterId: editor._id, reason: 'SPAM' });
  await ok(send(author, work, house));
});

test('consent for one publisher, or for an older text, is not consent for another', async () => {
  const other = (await partner()).publisher;
  expect(code(await send(author, work, house, { consent: { publisherId: other.id, version: 'taslak-2026-12-27' } }))).toBe('CONSENT_REQUIRED');
  expect(code(await send(author, work, house, { consent: { publisherId: house.id, version: 'eski' } }))).toBe('CONSENT_REQUIRED');
  expect(await OfferRequest.countDocuments()).toBe(0);
});

test('the author must have the package, be an adult with a known birth date and own the book', async () => {
  const plain = await adult(), theirs = await finishedBook(plain); await interested(theirs.book, 100);
  expect(code(await send(plain, theirs, house))).toBe('ENTITLEMENT_REQUIRED');
  expect(code(await send(author, theirs, house))).toBe('FORBIDDEN');
  const young = await writer({ birthDate: `${new Date().getFullYear() - 16}-01-01` }), youngWork = await finishedBook(young); await interested(youngWork.book, 100);
  expect(code(await send(young, youngWork, house))).toBe('ADULT_REQUIRED');
  const unknown = await writer({ birthDate: '2000-01-01', birthDateSource: 'DEFAULT' }), unknownWork = await finishedBook(unknown); await interested(unknownWork.book, 100);
  expect(code(await send(unknown, unknownWork, house))).toBe('BIRTH_DATE_REQUIRED');
});

test('changed prices, hidden or foreign chapters and contact details in the note are refused', async () => {
  const row = (await PublisherPriceTable.findOne().lean()).rows;
  await PublisherPriceTable.create({ publisherId: house._id, version: 2, validUntil: new Date(Date.now() + DAY), rows: row });
  expect(code(await send(author, work, house))).toBe('CONFLICT');
  const current = { priceTableVersion: 2 };
  await Chapter.updateOne({ _id: work.chapters[0]._id }, { isHidden: true });
  expect(code(await send(author, work, house, current))).toBe('CONFLICT');
  const visible = { ...current, sampleChapterIds: [work.chapters[1].id] };
  expect(code(await send(author, work, house, { ...visible, message: 'Beni ara: 0532 123 45 67' }))).toBe('CONTACT_IN_MESSAGE');
  expect((await send(author, work, house, { ...visible, sampleChapterIds: [] })).errors).toBeDefined();
  await ok(send(author, work, house, visible));
});

test('one open request per book and publisher, also at the same moment', async () => {
  const results = await Promise.all([send(author, work, house), send(author, work, house)]);
  expect(results.map(code).filter(Boolean)).toEqual(['CONFLICT']);
  await ok(close(author, (await OfferRequest.findOne()).id));
  await ok(send(author, work, house));
});

test('the status only moves forward', async () => {
  const id = await start();
  expect(code(await share(author, id))).toBe('CONFLICT'); // Nobody has answered yet.
  expect((await ok(open(editor, id))).openPublisherRequest).toMatchObject({ status: 'VIEWED', bookTitle: 'Fener' });
  await ok(write(editor, id)); expect(await status(id)).toBe('REPLIED');
  await ok(open(editor, id)); expect(await status(id)).toBe('REPLIED');
  const shared = (await ok(share(author, id))).shareOfferContact;
  expect(shared).toEqual({ email: 'yazar@iletisim.test', phone: '' });
  expect((await ok(open(editor, id))).openPublisherRequest).toMatchObject({ status: 'CONTACT_SHARED', respondBy: null, contact: { email: 'yazar@iletisim.test', phone: '' } });
  expect(code(await decline(editor, id))).toBe('CONFLICT');
  await ok(write(editor, id)); expect(await status(id)).toBe('CONTACT_SHARED');
  await ok(close(editor, id));
  for (const step of [close(author, id), share(author, id), decline(editor, id), write(author, id), write(editor, id)]) expect(code(await step)).toBe('CONFLICT');
  expect((await OfferRequest.findById(id)).statusHistory.map(step => `${step.status}/${step.by}`)).toEqual(['SENT/AUTHOR', 'VIEWED/PUBLISHER', 'REPLIED/PUBLISHER', 'CONTACT_SHARED/AUTHOR', 'CLOSED/PUBLISHER']);
});

test('a declined request is closed and the author is told', async () => {
  const id = await start();
  expect((await ok(decline(editor, id))).declineOfferRequest).toMatchObject({ status: 'DECLINED', open: false });
  expect((await Notification.findOne({ userId: author._id, type: 'OFFER_UPDATE' })).title).toContain('kabul etmedi');
  expect(code(await write(author, id))).toBe('CONFLICT');
});

test('each side does only its own steps', async () => {
  const id = await start();
  expect(code(await open(author, id))).toBe('FORBIDDEN');
  expect(code(await decline(author, id))).toBe('FORBIDDEN');
  expect(code(await share(editor, id))).toBe('FORBIDDEN');
});

test('the talk shows sides, not people; contact details wait for the author’s decision', async () => {
  const id = await start(), READ = `{ offerMessages(parentType: REQUEST, parentId: "${id}") { total items { side mine text } } }`;
  expect(code(await write(author, id, 'Numaram 0532 123 45 67'))).toBe('CONTACT_IN_MESSAGE');
  expect((await ok(write(editor, id, 'Bizi 0212 123 45 67 numarasından arayabilirsiniz'))).sendOfferMessage.side).toBe('PUBLISHER');
  await ok(share(author, id)); await ok(write(author, id, 'Numaram 0532 123 45 67'));
  const talk = (await ok(run(READ, author))).offerMessages;
  expect(talk).toMatchObject({ total: 3, items: [{ side: 'AUTHOR', mine: true }, { side: 'PUBLISHER', mine: false }, { side: 'AUTHOR', mine: true }] });
});

test('strangers, other publishers, administrators and accounts without a publisher find nothing', async () => {
  const id = await start(), other = (await partner()).user, loose = await member({ role: 'PUBLISHER' }), admin = await member({ role: 'ADMIN' });
  const read = user => run(`{ offerMessages(parentType: REQUEST, parentId: "${id}") { total } }`, user);
  for (const user of [await adult(), other, admin]) { expect(code(await open(user, id))).toBe('NOT_FOUND'); expect(code(await read(user))).toBe('NOT_FOUND'); expect(code(await write(user, id))).toBe('NOT_FOUND'); }
  expect(code(await open(loose, id))).toBe('PUBLISHER_REQUIRED');
  expect(code(await run('{ publisherRequests { total } }', loose))).toBe('PUBLISHER_REQUIRED');
  expect((await ok(run('{ publisherRequests { total } }', other))).publisherRequests.total).toBe(0);
  expect(await status(id)).toBe('SENT');
  await Publisher.updateOne({ _id: house._id }, { isActive: false });
  expect(code(await open(editor, id))).toBe('PUBLISHER_CLOSED');
});

test('the author keeps the list and can close it after the package has ended', async () => {
  const id = await start();
  const { default: ComplimentaryGrant } = await import('../src/models/complimentaryGrant.js'); await ComplimentaryGrant.deleteMany({});
  const list = (await ok(run('{ myOfferRequests { total items { id publisher { name } estimate { totalMinor } } } }', author))).myOfferRequests;
  expect(list).toEqual({ total: 1, items: [{ id, publisher: { name: house.name }, estimate: { totalMinor: 4500000 } }] });
  await ok(close(author, id));
});

test('deleting the account erases the dossier, the talk and the name, but keeps the bare row', async () => {
  const id = await start(); await ok(write(editor, id)); await ok(share(author, id));
  await eraseLinkedRecords(author._id);
  const row = await OfferRequest.findById(id).lean();
  expect(row).toMatchObject({ status: 'CLOSED', open: false });
  for (const field of ['authorId', 'dossierSnapshot', 'contactShare']) expect(row[field]).toBeUndefined();
  expect(await OfferMessage.countDocuments()).toBe(0);
  expect((await ok(run('{ publisherRequests { items { status bookTitle dossier { title } } } }', editor))).publisherRequests.items).toEqual([{ status: 'CLOSED', bookTitle: null, dossier: null }]);
});

test('a member who leaves Betik leaves the publisher but not the talk', async () => {
  const id = await start(); await ok(write(editor, id)); await eraseLinkedRecords(editor._id);
  expect((await Publisher.findById(house._id)).memberIds).toHaveLength(0);
  expect((await OfferMessage.findOne({ side: 'PUBLISHER' }).lean()).senderId).toBeUndefined();
});

test('24 months after closing the personal part is erased, once', async () => {
  const id = await start(); await ok(close(author, id));
  const closed = (await OfferRequest.findById(id)).closedAt, later = months => { const date = new Date(closed); date.setUTCMonth(date.getUTCMonth() + months); return date; };
  expect(await eraseOldOffers({ now: later(23) })).toBe(0);
  expect(await eraseOldOffers({ now: new Date(later(24).getTime() + DAY) })).toBe(1);
  expect((await OfferRequest.findById(id).lean()).dossierSnapshot).toBeUndefined();
  expect(await OfferMessage.countDocuments()).toBe(0);
  expect(await eraseOldOffers({ now: later(30) })).toBe(0);
});

test('administrators see who talks to whom, not what', async () => {
  const id = await start(), admin = await member({ role: 'ADMIN' });
  expect((await ok(run('{ adminOfferRequests { items { id status bookTitle publisherName authorUsername } } }', admin))).adminOfferRequests.items).toEqual([{ id, status: 'SENT', bookTitle: 'Fener', publisherName: house.name, authorUsername: author.username }]);
  expect(code(await run('{ adminOfferRequests { total } }', editor))).toBe('FORBIDDEN');
});
