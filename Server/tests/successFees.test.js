import { connect, clearDatabase, closeDatabase } from './db.js';
import { member } from './subscriptionFixtures.js';
import { adult, code, finishedBook, interested, ok, openPublishing, partner, run, send, writer } from './publishingFixtures.js';
import AdminAudit from '../src/models/adminAudit.js';
import OfferRequest from '../src/models/offerRequest.js';
import PublisherOffer from '../src/models/publisherOffer.js';
import SuccessFee from '../src/models/successFee.js';

let restore, admin, author, work;
beforeAll(async () => { restore = openPublishing(); await connect(); }, 60000);
afterAll(async () => { restore(); await closeDatabase(); });
afterEach(clearDatabase);
beforeEach(async () => { admin = await member({ role: 'ADMIN' }); author = await adult(); work = await finishedBook(author); });

const percent = { kind: 'PERCENT_OF_FIRST_PRINT', percent: 5 }, fixed = { kind: 'FIXED', amountMinor: 250000 };
const talk = async (rule, status = 'ACCEPTED_FOR_TALKS') => {
  const { user, publisher } = await partner({ successFeeRule: rule });
  const offer = await PublisherOffer.create({ publisherId: publisher._id, bookId: work.book._id, authorId: author._id, bookTitle: 'Fener', dealType: 'TRADITIONAL', terms: { royaltyPercent: 10, advance: false, printRun: 500, rightsYears: 3, ebookRights: true }, validUntil: new Date(Date.now() + 86400000), status });
  return { editor: user, publisher, id: offer.id };
};
const report = (user, id, type = 'TRADITIONAL', value = null, parent = 'OFFER') => run('mutation($p: OfferThreadType!, $id: ID!, $d: DealType!, $v: Int) { reportDealSigned(parentType: $p, parentId: $id, dealType: $d, firstPrintMinor: $v) { state type } }', user, { p: parent, id, d: type, v: value });
const confirm = (user, id, confirmed = true, parent = 'OFFER') => run(`mutation { confirmDealSigned(parentType: ${parent}, parentId: "${id}", confirmed: ${confirmed}) { state } }`, user);
const LIST = '{ successFees { total items { id status amountMinor publisherName } totals { status count amountMinor } waitingForRule { id } } }';

test('a fee exists only after both sides have said yes', async () => {
  const { editor, id, publisher } = await talk(percent);
  expect((await ok(report(editor, id, 'TRADITIONAL', 4500000))).reportDealSigned.state).toBe('REPORTED');
  expect(await SuccessFee.countDocuments()).toBe(0);
  await ok(confirm(author, id));
  expect(await SuccessFee.findOne().lean()).toMatchObject({ amountMinor: 225000, status: 'PENDING_INVOICE', dealType: 'TRADITIONAL', publisherId: publisher._id, rule: percent });
  expect(code(await confirm(author, id))).toBe('CONFLICT'); expect(code(await report(editor, id, 'TRADITIONAL', 1))).toBe('CONFLICT');
  expect(await SuccessFee.countDocuments()).toBe(1);
});

test('the author can say no, and the publisher can correct the report', async () => {
  const { editor, id } = await talk(fixed);
  await ok(report(editor, id)); expect((await ok(confirm(author, id, false))).confirmDealSigned.state).toBe('REJECTED');
  expect(await SuccessFee.countDocuments()).toBe(0);
  await ok(report(editor, id)); await ok(confirm(author, id)); expect((await SuccessFee.findOne()).amountMinor).toBe(250000);
});

test('a deal the author pays for is waived unless the rule says otherwise', async () => {
  const usual = await talk(fixed); await ok(report(usual.editor, usual.id, 'AUTHOR_FUNDED')); await ok(confirm(author, usual.id));
  expect(await SuccessFee.findOne({ sourceId: usual.id })).toMatchObject({ status: 'WAIVED', amountMinor: 0 });
  const charged = await talk({ ...fixed, chargeAuthorFunded: true }); await ok(report(charged.editor, charged.id, 'AUTHOR_FUNDED')); await ok(confirm(author, charged.id));
  expect(await SuccessFee.findOne({ sourceId: charged.id })).toMatchObject({ status: 'PENDING_INVOICE', amountMinor: 250000 });
});

test('roles, open talks and the value of the first print are checked', async () => {
  const { editor, id } = await talk(percent), early = await talk(fixed, 'VIEWED');
  expect(code(await report(author, id))).toBe('FORBIDDEN'); expect(code(await report(editor, id))).toBe('FIRST_PRINT_REQUIRED'); expect(code(await report(early.editor, early.id))).toBe('CONFLICT');
  await ok(report(editor, id, 'TRADITIONAL', 100)); expect(code(await confirm(editor, id))).toBe('FORBIDDEN'); expect(code(await confirm(await adult(), id))).toBe('NOT_FOUND');
});

test('without a rule nothing is guessed; the deal waits until an administrator enters one', async () => {
  const { editor, id, publisher } = await talk(null); await ok(report(editor, id)); await ok(confirm(author, id));
  expect((await ok(run(LIST, admin))).successFees).toMatchObject({ total: 0, waitingForRule: [{ id }] });
  await ok(run('mutation($id: ID!, $r: SuccessFeeRuleInput!) { savePublisher(id: $id, input: { successFeeRule: $r }, reason: "Sözleşme kuralı") { id } }', admin, { id: publisher.id, r: fixed }));
  expect((await ok(run(LIST, admin))).successFees).toMatchObject({ total: 1, items: [{ amountMinor: 250000, publisherName: publisher.name }], waitingForRule: [] });
});

test('a request can end in a deal too', async () => {
  const sender = await writer(), book = await finishedBook(sender), { user: editor, publisher } = await partner({ successFeeRule: fixed }); await interested(book.book, 100);
  const { id } = (await ok(send(sender, book, publisher))).sendOfferRequest;
  expect(code(await report(editor, id, 'TRADITIONAL', null, 'REQUEST'))).toBe('CONFLICT');
  await OfferRequest.updateOne({ _id: id }, { status: 'CONTACT_SHARED' });
  await ok(report(editor, id, 'TRADITIONAL', null, 'REQUEST')); await ok(confirm(sender, id, true, 'REQUEST'));
  expect(await SuccessFee.findOne().lean()).toMatchObject({ sourceType: 'REQUEST', amountMinor: 250000 });
});

test('administrators move a fee along, with a reason in the audit', async () => {
  const { editor, id } = await talk(fixed); await ok(report(editor, id)); await ok(confirm(author, id));
  const fee = await SuccessFee.findOne(), step = (status, user = admin) => run(`mutation { updateSuccessFee(id: "${fee.id}", status: ${status}, reason: "Fatura işlemi") { status } }`, user);
  expect(code(await step('INVOICED', editor))).toBe('FORBIDDEN'); expect(code(await run(LIST, editor))).toBe('FORBIDDEN');
  expect(code(await step('PAID'))).toBe('CONFLICT'); await ok(step('INVOICED')); await ok(step('PAID')); expect(code(await step('WAIVED'))).toBe('CONFLICT');
  expect((await ok(run(LIST, admin))).successFees.totals.find(row => row.status === 'PAID')).toEqual({ status: 'PAID', count: 1, amountMinor: 250000 });
  expect(await AdminAudit.countDocuments({ resource: 'SuccessFee' })).toBe(2);
});
