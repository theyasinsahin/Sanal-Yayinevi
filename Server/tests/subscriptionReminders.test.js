import { jest } from '@jest/globals';

const sendMail = jest.fn();
jest.unstable_mockModule('../src/config/smtp.js', () => ({ default: { sendMail }, contactRecipient: () => 'x@example.test' }));
const { connect, clearDatabase, closeDatabase } = await import('./db.js');
const { DAY, member, subscription } = await import('./subscriptionFixtures.js');
const { sendReminders } = await import('../src/services/subscriptionReminders.js');
const { default: SubscriptionNotice } = await import('../src/models/subscriptionNotice.js');
const { default: Subscription } = await import('../src/models/subscription.js');
const { default: mongoose } = await import('mongoose');

const now = new Date('2027-03-01T09:00:00Z');
const after = days => new Date(now.getTime() + days * DAY);
beforeAll(connect);
afterAll(closeDatabase);
beforeEach(() => { jest.spyOn(console, 'error').mockImplementation(() => {}); sendMail.mockReset().mockResolvedValue({ accepted: ['x'] }); });
afterEach(async () => { jest.restoreAllMocks(); await clearDatabase(); });
const sent = () => sendMail.mock.calls.map(([message]) => message);

test.each([
  ['a monthly renewal', { currentPeriodEnd: after(3) }, 'yenilenecek', '49,00'],
  ['a yearly renewal', { period: 'YEARLY', priceMinor: 44900, currentPeriodEnd: after(7) }, 'yenilenecek', '449,00'],
  ['the end of a trial', { status: 'TRIALING', trialEndsAt: after(2), currentPeriodEnd: after(2) }, 'Deneme süren', '49,00'],
  ['a failed payment', { status: 'PAST_DUE', currentPeriodEnd: after(-1) }, 'alınamadı', '49,00'],
])('%s is announced once', async (_, state, subject, amount) => {
  const user = await member(); await subscription(user, 'READER', state);
  await Promise.all([sendReminders({ now }), sendReminders({ now })]);
  await sendReminders({ now: after(0.5) });
  expect(sent()).toHaveLength(1);
  expect(sent()[0].to).toBe(user.email);
  expect(sent()[0].subject).toContain(subject);
  expect(sent()[0].text).toContain(amount);
  expect(sent()[0].text).toContain('/profile?sekme=settings&bolum=abonelik');
});

test.each([
  ['a monthly renewal is more than three days away', { currentPeriodEnd: after(3.1) }],
  ['a yearly renewal is more than seven days away', { period: 'YEARLY', currentPeriodEnd: after(7.1) }],
  ['a trial ends in more than two days', { status: 'TRIALING', currentPeriodEnd: after(2.1) }],
  ['the package was canceled', { status: 'CANCELED', currentPeriodEnd: after(1) }],
  ['the package has ended', { status: 'EXPIRED', open: false, currentPeriodEnd: after(1) }],
])('nothing is sent when %s', async (_, state) => {
  await subscription(await member(), 'READER', state); await sendReminders({ now });
  expect(sent()).toEqual([]);
});

test('the next period is announced again, a frozen account never', async () => {
  const item = await subscription(await member(), 'READER', { currentPeriodEnd: after(2) });
  await subscription(await member({ isActive: false }), 'READER', { currentPeriodEnd: after(2) });
  await sendReminders({ now });
  item.currentPeriodEnd = after(33); await item.save();
  await sendReminders({ now: after(31) });
  expect(sent()).toHaveLength(2);
});

test('a reminder that could not be delivered is tried again', async () => {
  await subscription(await member(), 'READER', { currentPeriodEnd: after(2) });
  sendMail.mockRejectedValueOnce(new Error('SMTP'));
  await sendReminders({ now });
  expect(await SubscriptionNotice.countDocuments()).toBe(0);
  await sendReminders({ now });
  expect(sent()).toHaveLength(2);
  expect(await SubscriptionNotice.countDocuments()).toBe(1);
});

test('everyone is told when a great many packages renew on the same day', async () => {
  const user = await member(), one = await subscription(user, 'READER', { currentPeriodEnd: after(2) }), { _id, ...copy } = one.toObject();
  await Subscription.collection.insertMany(Array.from({ length: 204 }, (_, index) => ({ ...copy, userId: new mongoose.Types.ObjectId(), providerRefs: { subscription: `bulk-${index}` } })));
  const last = await subscription(await member(), 'READER', { currentPeriodEnd: after(2.5) });
  await sendReminders({ now });
  await sendReminders({ now });
  expect(await SubscriptionNotice.countDocuments({ subscriptionId: last._id })).toBe(1);
  expect(sent()).toHaveLength(2);
});
