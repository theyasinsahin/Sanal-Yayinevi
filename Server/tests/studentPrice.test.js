import { jest } from '@jest/globals';

const sendMail = jest.fn();
jest.unstable_mockModule('../src/config/smtp.js', () => ({ default: { sendMail }, contactRecipient: () => 'x@example.test' }));
const { connect, clearDatabase, closeDatabase } = await import('./db.js');
const { buy, buyer, DAY } = await import('./subscriptionFixtures.js');
const { default: Subscription } = await import('../src/models/subscription.js');
const { default: SubscriptionEvent } = await import('../src/models/subscriptionEvent.js');
const { default: StudentVerification } = await import('../src/models/studentVerification.js');
const { fakeBank, fakeProvider } = await import('../src/services/payments/fakeProvider.js');
const service = await import('../src/services/subscriptionService.js');
const entitlements = await import('../src/services/entitlementService.js');
const { moveEndedStudents } = await import('../src/services/studentPriceService.js');
const { sendReminders } = await import('../src/services/subscriptionReminders.js');

let now, user, item;
const verifiedFor = days => StudentVerification.findOneAndUpdate({ userId: user._id }, { $set: { emailHash: 'okul', verifiedAt: now, expiresAt: new Date(now.getTime() + days * DAY) } }, { upsert: true });
/** The hourly job, a day at a time. */
async function live(days) {
  for (let day = 0; day < days; day++) {
    now = new Date(now.getTime() + DAY);
    await service.reconcileDue({ now }); await service.expireDue({ now }); await moveEndedStudents({ now }); await sendReminders({ now });
  }
}
const paid = async () => (await SubscriptionEvent.find({ type: 'PAYMENT' }).sort({ periodStart: 1 })).map(event => event.amountMinor);
const mails = word => sendMail.mock.calls.map(([mail]) => mail).filter(mail => mail.subject.includes(word));
const shown = async () => (await service.mySubscriptions({ user }))[0];
beforeAll(async () => { process.env.SUBSCRIPTIONS_ENABLED = 'true'; await connect(); });
afterAll(async () => { delete process.env.SUBSCRIPTIONS_ENABLED; await closeDatabase(); });
beforeEach(async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {}); sendMail.mockReset().mockResolvedValue({ accepted: ['x'] });
  now = new Date(); fakeBank.reset(); fakeBank.setClock(() => now); user = await buyer();
  await verifiedFor(50); item = (await buy(user, { variant: 'STUDENT' }, { now })).subscription;
});
afterEach(async () => { jest.restoreAllMocks(); await clearDatabase(); });

test('told a month before, a student who does not verify again goes on at the standard price without a gap', async () => {
  await live(19);
  expect(mails('Öğrenci doğrulaman')).toHaveLength(0);
  await live(2);
  expect(mails('Öğrenci doğrulaman')).toHaveLength(1);
  expect(mails('Öğrenci doğrulaman')[0].text).toContain('49,00');
  // The first renewal comes before the verification ends (day 37 or so), the next one after it.
  await live(25);
  expect(await paid()).toEqual([2900, 2900]);
  expect(await shown()).toMatchObject({ variant: 'STUDENT', renewalMinor: 4900 });
  await live(30);
  expect(await paid()).toEqual([2900, 2900, 4900]);
  expect(await Subscription.findById(item._id)).toMatchObject({ status: 'ACTIVE', open: true, priceVariant: 'STANDARD', priceMinor: 4900 });
  expect(await entitlements.has(user._id, 'READER_GOALS', { now })).toBe(true);
  expect(await SubscriptionEvent.countDocuments({ type: 'PRICE_CHANGED' })).toBe(1);
  expect(await SubscriptionEvent.countDocuments({ type: 'PROBLEM' })).toBe(0);
  expect(mails('Öğrenci doğrulaman')).toHaveLength(1);
  expect(mails('yenilenecek').at(-1).text).toContain('49,00');
  await live(31);
  expect(await paid()).toEqual([2900, 2900, 4900, 4900]);
});

test('verifying again keeps the student price', async () => {
  await live(30); await verifiedFor(365); await live(60);
  expect(new Set(await paid())).toEqual(new Set([2900]));
  expect(await shown()).toMatchObject({ variant: 'STUDENT', renewalMinor: 2900 });
});

test('nobody pays more when the e-mail could not be delivered', async () => {
  sendMail.mockRejectedValue(new Error('SMTP')); await live(75);
  expect(new Set(await paid())).toEqual(new Set([2900]));
});

test('a canceled package is not moved', async () => {
  await live(45); await service.cancelSubscription({ user }, item.id, { now }); await live(40);
  expect(await paid()).toEqual([2900, 2900]);
  expect((await Subscription.findById(item._id)).status).toBe('EXPIRED');
});

test('a lost answer and a cancellation in between leave one successor, and it is not charged after the cancellation', async () => {
  await live(60);
  const change = fakeProvider.changePrice, lost = jest.spyOn(fakeProvider, 'changePrice').mockImplementationOnce(async (...args) => { await change(...args); throw new Error('timeout'); });
  await live(6);
  expect((await Subscription.findById(item._id)).priceVariant).toBe('STANDARD');
  lost.mockRestore();
  const moved = await Subscription.findById(item._id), old = moved.providerRefs.subscription;
  await Subscription.updateOne({ _id: item._id }, { $set: { priceVariant: 'STUDENT', status: 'CANCELED' } });
  const { moveToStandard } = await import('../src/services/studentPriceService.js');
  const after = await moveToStandard(await Subscription.findById(item._id));
  expect(after.providerRefs.subscription).not.toBe(old);
  await service.sendProviderCancellations();
  expect(fakeBank.record(after.providerRefs.subscription).status).toBe('CANCELED');
});
