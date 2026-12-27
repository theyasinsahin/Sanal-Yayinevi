import { connect, clearDatabase, closeDatabase } from './db.js';
import { adult, code, DAY, finishedBook, interested, ok, openPublishing, partner, run, specs, writer } from './publishingFixtures.js';
import Publisher from '../src/models/publisher.js';
import PublisherPriceTable from '../src/models/publisherPriceTable.js';
import { suggestedPages } from '../src/config/publishing.js';

let restore, author, work, publisher;
beforeAll(async () => { restore = openPublishing(); await connect(); }, 60000);
afterAll(async () => { restore(); await closeDatabase(); });
afterEach(clearDatabase);
beforeEach(async () => { author = await writer(); work = await finishedBook(author, {}, ['kelime '.repeat(5400)]); ({ publisher } = await partner()); });

const estimate = (user, extra = {}, to = publisher) => run(`query($b: ID!, $p: ID!, $s: PrintSpecsInput!) { estimatePrint(bookId: $b, publisherId: $p, specs: $s) { priceTableVersion priceTableDate unitMinor totalMinor deals { authorCostMinor template { type } } } }`, user, { b: work.book.id, p: to.id, s: specs(extra) });
const TAB = 'query($b: ID!) { authorPublishing(bookId: $b) { interestCount wordCount blockers suggestedPages { size pages } chapters { title } consent { version body } publishers { name thresholdReached pricesExpired options { quantities } } } }';
const tab = user => run(TAB, user, { b: work.book.id });

test('the price comes from the table, with the author share of every template', async () => {
  const result = (await ok(estimate(author))).estimatePrint;
  expect(result).toMatchObject({ priceTableVersion: 1, unitMinor: 9000, totalMinor: 4500000, deals: [{ authorCostMinor: 0, template: { type: 'TRADITIONAL' } }, { authorCostMinor: 2250000, template: { type: 'CO_PUBLISHING' } }] });
  expect(result.priceTableDate).toBeTruthy();
});

test('nothing is made up for a choice the table does not hold', async () => {
  for (const extra of [{ quantity: 750 }, { pages: 321 }, { paper: 'SAMUA' }, { size: 'CM_16X24' }]) expect(code(await estimate(author, extra))).toBe('NO_PRICE');
  expect((await estimate(author, { pages: 3 })).errors).toBeDefined();
});

test('an expired or missing table gives a reason instead of a price', async () => {
  await PublisherPriceTable.updateMany({}, { validUntil: new Date(Date.now() - DAY) });
  expect(code(await estimate(author))).toBe('PRICES_EXPIRED');
  expect((await ok(tab(author))).authorPublishing.publishers[0]).toMatchObject({ pricesExpired: true, options: [] });
  await PublisherPriceTable.deleteMany({});
  expect(code(await estimate(author))).toBe('PRICES_MISSING');
});

test('the calculator needs the author package and an own book', async () => {
  const plain = await adult(); const own = await finishedBook(plain);
  expect(code(await estimate(plain))).toBe('FORBIDDEN');
  work = own; expect(code(await estimate(plain))).toBe('ENTITLEMENT_REQUIRED');
  // The overview is no secret: it shows what is missing, without a price.
  expect((await ok(tab(plain))).authorPublishing.publishers[0].options).toEqual([{ quantities: [500, 1000] }]);
});

test('the tab shows the page suggestion, the interest and whether it is enough', async () => {
  await interested(work.book, 99);
  let shown = (await ok(tab(author))).authorPublishing;
  expect(shown).toMatchObject({ interestCount: 99, wordCount: 5400, blockers: [], chapters: [{ title: 'Bölüm 1' }] });
  expect(shown.suggestedPages.find(item => item.size === 'CM_13_5X21').pages).toBe(20);
  expect(shown.publishers[0].thresholdReached).toBe(false);
  await interested(work.book, 1);
  shown = (await ok(tab(author))).authorPublishing;
  expect(shown.publishers[0].thresholdReached).toBe(true);
  expect(shown.consent.body).toContain('TODO(KVKK)');
  expect([suggestedPages(0, 'CM_16X24'), suggestedPages(10 ** 9, 'CM_16X24')]).toEqual([16, 2000]);
});

test('only complete partner records are offered', async () => {
  for (const change of [{ isPartner: false }, { isActive: false }, { memberIds: [] }, { dealTemplates: [] }]) {
    const other = (await partner(change)).publisher;
    expect(code(await estimate(author, {}, other))).toBe('NOT_FOUND');
  }
  expect((await ok(tab(author))).authorPublishing.publishers).toHaveLength(1);
  expect(await Publisher.countDocuments()).toBe(5);
});

test('everything is closed while the flag is off', async () => {
  process.env.PUBLISHER_OFFERS_ENABLED = 'false';
  try { expect(code(await tab(author))).toBe('FEATURE_DISABLED'); expect(code(await estimate(author))).toBe('FEATURE_DISABLED'); } finally { process.env.PUBLISHER_OFFERS_ENABLED = 'true'; }
});
