import { jest } from '@jest/globals';
import { getNamedType, isObjectType } from 'graphql';
import schema from '../src/graphql/schema.js';
import { connect, clearDatabase, closeDatabase } from './db.js';
import { code, finishedBook, interested, ok, openPublishing, partner, run, send, writer } from './publishingFixtures.js';
import OfferRequest from '../src/models/offerRequest.js';
import { refreshDiscovery } from '../src/services/publisherDiscoveryService.js';
import ReadingProgress from '../src/models/readingProgress.js';

/** Root fields that answer to a publisher. A new one has to be added here, or the test below fails. */
const PUBLISHER_FIELDS = ['publisherCatalog', 'publisherManuscriptReview', 'myPublisher', 'publisherRequests', 'openPublisherRequest', 'declineOfferRequest', 'offerMessages', 'sendOfferMessage', 'saveDealTemplates', 'savePriceTable',
  'publisherDiscovery', 'sentPublisherOffers', 'sentPublisherOffer', 'sendPublisherOffer', 'withdrawOffer', 'reportDealSigned'];
const roots = { ...schema.getQueryType().getFields(), ...schema.getMutationType().getFields() };

jest.setTimeout(20000);
let restore;
beforeAll(async () => { restore = openPublishing(); await connect(); }, 60000);
afterAll(async () => { restore(); await closeDatabase(); });
afterEach(clearDatabase);

/** Every scalar below a field, so nothing a publisher could ask for is left out. */
function everything(type, seen = []) {
  type = getNamedType(type);
  if (!isObjectType(type)) return '';
  const fields = Object.values(type.getFields()).filter(field => !field.args.some(arg => String(arg.type).endsWith('!')) && !seen.includes(getNamedType(field.type).name));
  return ` { ${fields.map(field => `${field.name}${everything(field.type, [...seen, type.name])}`).join(' ')} }`;
}
function reachable(type, found = new Set()) {
  type = getNamedType(type);
  if (isObjectType(type) && !found.has(type.name)) { found.add(type.name); Object.values(type.getFields()).forEach(field => reachable(field.type, found)); }
  return found;
}

test('publisher answers cannot reach an account, a book or a reader through the schema', () => {
  for (const name of PUBLISHER_FIELDS) {
    const types = reachable(roots[name].type);
    for (const type of ['User', 'Book', 'Chapter', 'BookReader', 'Comment', 'ReadingProgress']) expect([name, type, types.has(type)]).toEqual([name, type, false]);
  }
  const named = Object.keys(roots).filter(name => /publisher/i.test(name) && !/^admin|savePublisher$|authorPublishing|^myPublisherOffers$|^openPublisherOffer$|^blockPublisher$|^blockedPublishers$/.test(name));
  expect(PUBLISHER_FIELDS).toEqual(expect.arrayContaining(named));
});

test('no reader, private field or account detail of the author is in any answer to a publisher', async () => {
  const { user: editor, publisher } = await partner(), author = await writer({ email: 'gizli.yazar@ozel.test', birthDate: '1988-03-09' });
  const work = await finishedBook(author), readers = await interested(work.book, 100);
  await ReadingProgress.insertMany(readers.slice(0, 10).map((reader, index) => ({ userId: reader._id, bookId: work.book._id, isCompleted: index < 4 })));
  const { id } = (await ok(send(author, work, publisher))).sendOfferRequest;
  await refreshDiscovery();
  await ok(run(`mutation { sendPublisherOffer(bookId: "${work.book.id}", dealType: TRADITIONAL, validDays: 10, terms: { royaltyPercent: 10, advance: false, printRun: 500, rightsYears: 3, ebookRights: true }) { id } }`, editor));
  const answers = await Promise.all([
    run(`{ publisherRequests ${everything(roots.publisherRequests.type)} }`, editor),
    run(`mutation { openPublisherRequest(id: "${id}") ${everything(roots.openPublisherRequest.type)} }`, editor),
    run(`{ offerMessages(parentType: REQUEST, parentId: "${id}") ${everything(roots.offerMessages.type)} }`, editor),
    run(`{ publisherCatalog ${everything(roots.publisherCatalog.type)} }`, editor),
    run(`{ publisherDiscovery ${everything(roots.publisherDiscovery.type)} }`, editor),
    run(`{ sentPublisherOffers ${everything(roots.sentPublisherOffers.type)} }`, editor),
    run(`{ myPublisher ${everything(roots.myPublisher.type)} }`, editor),
  ].map(ok));
  const sent = JSON.stringify(answers);
  expect(answers[1].openPublisherRequest.dossier).toMatchObject({ readerCount: 10, completionRate: 40, interestCount: 100 });
  for (const reader of readers) for (const value of [reader.id, reader.username, reader.email, reader.fullName]) expect(sent.includes(`"${value}"`)).toBe(false);
  for (const value of [author.id, author.email, author.username, '1988', 'birthDate']) expect(sent).not.toContain(value);
  expect(answers[1].openPublisherRequest.contact).toBeNull();
  const stored = JSON.stringify((await OfferRequest.findById(id).lean()).dossierSnapshot);
  for (const reader of readers) expect(stored).not.toContain(reader.email);
});

test('a completion rate from fewer than five readers is left out', async () => {
  const { user: editor, publisher } = await partner(), author = await writer(), work = await finishedBook(author), readers = await interested(work.book, 100);
  await ReadingProgress.insertMany(readers.slice(0, 4).map(reader => ({ userId: reader._id, bookId: work.book._id, isCompleted: true })));
  const { id } = (await ok(send(author, work, publisher))).sendOfferRequest;
  expect((await ok(run(`mutation { openPublisherRequest(id: "${id}") { dossier { readerCount completionRate } } }`, editor))).openPublisherRequest.dossier).toEqual({ readerCount: 4, completionRate: null });
});

test('the dossier reaches only the publisher the author chose', async () => {
  const chosen = await partner(), other = await partner(), author = await writer(), work = await finishedBook(author); await interested(work.book, 100);
  const { id } = (await ok(send(author, work, chosen.publisher))).sendOfferRequest;
  expect(code(await run(`mutation { openPublisherRequest(id: "${id}") { id } }`, other.user))).toBe('NOT_FOUND');
});
