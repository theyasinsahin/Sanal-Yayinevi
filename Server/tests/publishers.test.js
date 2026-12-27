import { connect, clearDatabase, closeDatabase } from './db.js';
import { member } from './subscriptionFixtures.js';
import { code, DAY, ok, priceRow, run } from './publishingFixtures.js';
import AdminAudit from '../src/models/adminAudit.js';
import Genre from '../src/models/genre.js';
import Publisher from '../src/models/publisher.js';
import PublisherPriceTable from '../src/models/publisherPriceTable.js';

let admin, editor;
beforeAll(async () => { await connect(); await Publisher.init(); }, 60000);
afterAll(closeDatabase);
afterEach(clearDatabase);
beforeEach(async () => { [admin, editor] = [await member({ role: 'ADMIN' }), await member({ role: 'PUBLISHER' })]; });

const FIELDS = 'id name shortName interestThreshold responseDays isPartner isActive setupNeeded contractVersion members { username } successFeeRule { kind amountMinor percent } priceTable { version expired rows { tiers { quantity totalMinor } } } dealTemplates { id type typeLabel authorCostPercent }';
const save = (input, id, user = admin) => run(`mutation($id: ID, $input: PublisherInput!) { savePublisher(id: $id, input: $input, reason: "Ortaklık kaydı") { ${FIELDS} } }`, user, { id, input });
const create = async (input = {}) => (await ok(save({ name: 'Deniz Yayınları', shortName: 'Deniz', memberUsernames: [editor.username], ...input }))).savePublisher;
const prices = (user, extra = {}) => run('mutation($p: ID, $b: Int!, $u: DateTime!, $r: [PriceRowInput!]!, $reason: String) { savePriceTable(publisherId: $p, baseVersion: $b, validUntil: $u, rows: $r, reason: $reason) { version rows { tiers { quantity unitMinor totalMinor } } } }', user,
  { b: 0, u: new Date(Date.now() + 30 * DAY).toISOString(), r: [priceRow()], ...extra });
const classic = { type: 'TRADITIONAL', title: 'Klasik', royaltyPercent: 10 };
const templates = (user, list, extra = {}) => run('mutation($p: ID, $t: [DealTemplateInput!]!, $reason: String) { saveDealTemplates(publisherId: $p, templates: $t, reason: $reason) { id type authorCostPercent royaltyPercent } }', user, { t: list, ...extra });

test('an administrator creates and changes a publisher, and every step is in the audit', async () => {
  const made = await create();
  expect(made).toMatchObject({ interestThreshold: 200, responseDays: 14, isPartner: false, isActive: true, setupNeeded: ['PARTNERSHIP', 'TRADITIONAL_TEMPLATE'], members: [{ username: editor.username }] });
  const changed = (await ok(save({ interestThreshold: 150, isPartner: true, contractVersion: 'v1', successFeeRule: { kind: 'PERCENT_OF_FIRST_PRINT', percent: 5 } }, made.id))).savePublisher;
  expect(changed).toMatchObject({ name: 'Deniz Yayınları', interestThreshold: 150, setupNeeded: ['TRADITIONAL_TEMPLATE'], successFeeRule: { kind: 'PERCENT_OF_FIRST_PRINT', percent: 5 } });
  await ok(save({ isActive: false }, made.id));
  const audit = await AdminAudit.find({ resource: 'Publisher' }).sort({ createdAt: 1 }).lean();
  expect(audit.map(entry => entry.action)).toEqual(['PUBLISHER_CREATE', 'PUBLISHER_UPDATE', 'PUBLISHER_UPDATE']);
  expect(audit[2]).toMatchObject({ actorId: admin._id, recordId: made.id, fields: ['isActive'], reason: 'Ortaklık kaydı' });
});

test('the genres of a publisher are read by name, and its prices one publisher at a time', async () => {
  const [novel, crime] = await Genre.create([{ name: 'Roman', slug: 'roman' }, { name: 'Polisiye', slug: 'polisiye' }]);
  const made = await create();
  await Publisher.updateOne({ _id: made.id }, { genreIds: [novel._id, crime._id] });
  const [item] = (await ok(run('{ adminPublishers { items { genres { id name } } } }', admin))).adminPublishers.items;
  expect(item.genres.map(genre => genre.name)).toEqual(['Polisiye', 'Roman']);
  const table = () => run('query($id: ID!) { adminPriceTable(publisherId: $id) { version rows { tiers { quantity } } } }', admin, { id: made.id });
  expect((await ok(table())).adminPriceTable).toBeNull();
  await ok(prices(editor));
  expect((await ok(table())).adminPriceTable).toMatchObject({ version: 1, rows: [{ tiers: [{ quantity: 500 }, { quantity: 1000 }] }] });
});

test('nobody else manages partners', async () => {
  for (const user of [null, await member(), editor]) {
    expect(code(await save({ name: 'Sahte', shortName: 'Sahte' }, null, user))).toBe('FORBIDDEN');
    expect(code(await run('{ adminPublishers { total } }', user))).toBe('FORBIDDEN');
    expect(code(await run('{ adminPriceTable(publisherId: "000000000000000000000001") { version } }', user))).toBe('FORBIDDEN');
  }
  expect(await Publisher.countDocuments()).toBe(0);
});

test('values outside the rules are refused', async () => {
  const made = await create();
  for (const input of [{ interestThreshold: 99 }, { interestThreshold: 301 }, { responseDays: 0 }, { logoUrl: 'http://example.test/a.png' }, { isPartner: true }, { memberUsernames: ['yok-boyle-biri'] }, { memberUsernames: [admin.username] }, { successFeeRule: { kind: 'FIXED' } }, { genreIds: ['0123456789abcdef01234567'] }]) {
    expect((await save(input, made.id)).errors).toBeDefined();
  }
  expect(await AdminAudit.countDocuments()).toBe(1);
});

test('a short name and a member belong to one publisher; publishers without members do not collide', async () => {
  await create();
  expect(code(await save({ name: 'Başka', shortName: 'DENİZ' }))).toBe('CONFLICT');
  expect(code(await save({ name: 'Başka', shortName: 'Başka', memberUsernames: [editor.username] }))).toBe('CONFLICT');
  await ok(save({ name: 'Boş Bir', shortName: 'Bir' })); await ok(save({ name: 'Boş İki', shortName: 'İki' }));
});

test('a member edits prices; each save is a new version and an outdated editor is refused', async () => {
  const made = await create();
  expect((await ok(prices(editor))).savePriceTable).toEqual({ version: 1, rows: [{ tiers: [{ quantity: 500, unitMinor: 9000, totalMinor: 4500000 }, { quantity: 1000, unitMinor: 7000, totalMinor: 7000000 }] }] });
  expect(code(await prices(editor))).toBe('CONFLICT');
  expect((await ok(prices(editor, { b: 1 }))).savePriceTable.version).toBe(2);
  expect(await PublisherPriceTable.countDocuments()).toBe(2);
  expect(await AdminAudit.countDocuments({ action: 'PUBLISHER_PRICES' })).toBe(0);
  expect((await prices(admin, { p: made.id, b: 2 })).errors).toBeDefined(); // An administrator gives a reason.
  await ok(prices(admin, { p: made.id, b: 2, reason: 'Yayınevi istedi' }));
  expect(await AdminAudit.countDocuments({ action: 'PUBLISHER_PRICES' })).toBe(1);
});

test('price rows that contradict each other or make no sense are refused', async () => {
  await create();
  const bad = [[], [priceRow(), priceRow({ pagesMin: 300, pagesMax: 400 })], [priceRow({ pagesMin: 200, pagesMax: 100 })], [priceRow({ tiers: [] })], [priceRow({ size: 'A4' })], [priceRow({ tiers: [{ quantity: 500, unitMinor: 1 }, { quantity: 500, unitMinor: 2 }] })], [priceRow({ tiers: [{ quantity: 500, unitMinor: 0 }] })]];
  for (const r of bad) expect((await prices(editor, { r })).errors).toBeDefined();
  expect((await prices(editor, { u: new Date(Date.now() - DAY).toISOString() })).errors).toBeDefined();
  await ok(prices(editor, { r: [priceRow(), priceRow({ pagesMin: 321, pagesMax: 400 }), priceRow({ paper: 'SAMUA' })] }));
});

test('the templates always keep one deal in which the publisher pays', async () => {
  const made = await create();
  expect(code(await templates(editor, [{ type: 'AUTHOR_FUNDED', title: 'Yazar öder', royaltyPercent: 40, authorCostPercent: 100 }]))).toBe('TRADITIONAL_REQUIRED');
  expect(code(await templates(editor, []))).toBe('TRADITIONAL_REQUIRED');
  const saved = (await ok(templates(editor, [{ ...classic, authorCostPercent: 80 }, { type: 'CO_PUBLISHING', title: 'Ortak', royaltyPercent: 22.5, authorCostPercent: 40 }]))).saveDealTemplates;
  expect(saved.map(item => item.authorCostPercent)).toEqual([0, 40]);
  const again = (await ok(templates(admin, [{ ...classic, id: saved[0].id }], { p: made.id, reason: 'Sadeleştirme' }))).saveDealTemplates;
  expect(again.map(item => item.id)).toEqual([saved[0].id]);
  expect((await templates(editor, [{ ...classic, royaltyPercent: 101 }])).errors).toBeDefined();
});

test('a publisher account without a publisher has nothing to edit, and members never see contract or fee', async () => {
  const mine = '{ myPublisher { name contractVersion successFeeRule { kind } } }';
  expect((await ok(run(mine, editor))).myPublisher).toBeNull();
  expect(code(await prices(editor))).toBe('PUBLISHER_REQUIRED');
  const made = await create({ isPartner: true, contractVersion: 'gizli-v1', successFeeRule: { kind: 'FIXED', amountMinor: 100 } });
  expect((await ok(run(mine, editor))).myPublisher).toEqual({ name: 'Deniz Yayınları', contractVersion: null, successFeeRule: null });
  await ok(save({ isActive: false }, made.id));
  expect(code(await prices(editor))).toBe('PUBLISHER_CLOSED');
  expect(code(await run(mine, await member()))).toBe('FORBIDDEN');
});
