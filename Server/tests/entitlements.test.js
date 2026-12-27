import mongoose from 'mongoose';
import { graphql } from 'graphql';
import schema from '../src/graphql/schema.js';
import { connect, clearDatabase, closeDatabase } from './db.js';
import { DAY, member, onSale, subscription } from './subscriptionFixtures.js';
import ComplimentaryGrant from '../src/models/complimentaryGrant.js';
import * as entitlements from '../src/services/entitlementService.js';
import { subscriptionConfigProblems } from '../src/services/payments/config.js';
import { createLoaders } from '../src/graphql/loaders.js';
import { ENTITLEMENTS, FREE_UNTIL_SALE, PLANS } from '../src/config/plans.js';

beforeAll(connect);
afterAll(closeDatabase);
afterEach(clearDatabase);
const rights = async user => [...await entitlements.list(user._id)].sort();
const sorted = keys => [...keys].sort();

test('prices, periods and rights match the decided packages', () => {
  expect(Object.fromEntries(Object.entries(PLANS).map(([code, plan]) => [code, plan.prices]))).toEqual({
    READER: { MONTHLY: 4900, YEARLY: 44900, STUDENT_MONTHLY: 2900 }, AUTHOR: { MONTHLY: 11900, YEARLY: 109900 },
    HOST: { MONTHLY: 9900, YEARLY: 89900 }, BUNDLE: { MONTHLY: 17900, YEARLY: 164900 },
  });
  expect(sorted(PLANS.BUNDLE.entitlements)).toEqual(sorted([...PLANS.READER.entitlements, ...PLANS.AUTHOR.entitlements, ...PLANS.HOST.entitlements, 'BUNDLE_BADGE', 'EARLY_ACCESS']));
  expect(new Set(ENTITLEMENTS).size).toBe(23);
});

describe('while subscriptions are switched off', () => {
  test('what is free today is open to everybody and nothing new is', async () => {
    expect(await rights(await member())).toEqual(sorted(FREE_UNTIL_SALE));
    // Reader insights, the print files and more than one room a month are paid from the first day.
    for (const paid of ['AUTHOR_CHAPTER_ANALYTICS', 'AUTHOR_PRINT_EXPORT', 'HOST_MULTI_ROOMS']) expect(FREE_UNTIL_SALE).not.toContain(paid);
  });
  test('administrators can try everything', async () => {
    expect(await rights(await member({ role: 'ADMIN' }))).toEqual(sorted(ENTITLEMENTS));
  });
  test('a complimentary package opens the new features', async () => {
    const user = await member(), admin = await member({ role: 'ADMIN' });
    await ComplimentaryGrant.create({ userId: user._id, plan: 'HOST', startsAt: new Date(), endsAt: new Date(Date.now() + DAY), reason: 'Deneme üyesi', grantedBy: admin._id });
    expect(await rights(user)).toEqual(sorted(new Set([...FREE_UNTIL_SALE, ...PLANS.HOST.entitlements])));
  });
});

test('once on sale, a member without a package has no paid right', () => onSale(async () => {
  expect(await rights(await member())).toEqual([]);
}));

test('two packages add up, and one member never gets another member\'s rights', () => onSale(async () => {
  const [user, other] = [await member(), await member()];
  await subscription(user, 'READER'); await subscription(user, 'HOST'); await subscription(other, 'AUTHOR');
  expect(await rights(user)).toEqual(sorted([...PLANS.READER.entitlements, ...PLANS.HOST.entitlements]));
}));

test('dates are compared on every read, even when no job has closed the record', () => onSale(async () => {
  const user = await member(), end = new Date(Date.now() + 10 * DAY);
  await subscription(user, 'READER', { status: 'CANCELED', currentPeriodEnd: end });
  const at = time => entitlements.has(user._id, 'READER_GOALS', { now: new Date(time) });
  expect(await at(end.getTime() - 1000)).toBe(true);
  expect(await at(end.getTime())).toBe(false);
}));

test('a renewal that failed or was not heard of keeps three days, a cancellation keeps none', () => onSale(async () => {
  for (const [status, days] of [['PAST_DUE', 3], ['ACTIVE', 3], ['CANCELED', 0]]) {
    const user = await member(), end = new Date(Date.now() - DAY);
    await subscription(user, 'READER', { status, currentPeriodEnd: end });
    expect(await entitlements.has(user._id, 'READER_GOALS')).toBe(days > 1);
    expect(await entitlements.has(user._id, 'READER_GOALS', { now: new Date(end.getTime() + 3 * DAY) })).toBe(false);
  }
}));

test('credit days from an earlier package are used after the paid period', () => onSale(async () => {
  const user = await member(), end = new Date(Date.now() - DAY);
  await subscription(user, 'BUNDLE', { status: 'CANCELED', currentPeriodEnd: end, creditDays: 4 });
  expect(await entitlements.has(user._id, 'EARLY_ACCESS')).toBe(true);
  expect(await entitlements.has(user._id, 'EARLY_ACCESS', { now: new Date(end.getTime() + 4 * DAY) })).toBe(false);
}));

test('closed accounts, unknown members and invalid ids have no rights', () => onSale(async () => {
  const user = await member({ isActive: false }); await subscription(user);
  expect(await rights(user)).toEqual([]);
  expect((await entitlements.list(new mongoose.Types.ObjectId())).size).toBe(0);
  expect((await entitlements.list('nope')).size).toBe(0);
}));

test('a locked feature names the right and the packages that open it', () => onSale(async () => {
  const user = await member();
  const refusal = await entitlements.require({ user }, 'AUTHOR_BETA_ROOM').catch(error => error);
  expect(refusal.message).toBe('Bu özellik hesabında açık değil.');
  expect(refusal.extensions).toEqual({ code: 'ENTITLEMENT_REQUIRED', entitlement: 'AUTHOR_BETA_ROOM', plans: ['AUTHOR', 'BUNDLE'] });
  expect((await entitlements.require({}, 'AUTHOR_BETA_ROOM').catch(error => error)).extensions.code).toBe('UNAUTHENTICATED');
  await expect(entitlements.require({ user }, 'TYPO')).rejects.toThrow('Unknown entitlement');
}));

test('one request asks the database once, however many features check', () => onSale(async () => {
  const user = await member(); await subscription(user, 'BUNDLE');
  const context = { user, loaders: createLoaders() };
  let commands = 0; const count = () => { commands++; };
  mongoose.set('debug', count);
  try {
    await Promise.all(ENTITLEMENTS.map(key => entitlements.require(context, key)));
    const result = await graphql({ schema, source: '{ me { id entitlements } }', contextValue: context });
    expect(result.errors).toBeUndefined();
    expect(sorted(result.data.me.entitlements)).toEqual(sorted(ENTITLEMENTS));
  } finally { mongoose.set('debug', false); }
  expect(commands).toBe(1);
}));

test('rights are shown only to their owner; packages and features are public', async () => {
  const [user, other] = [await member(), await member()];
  const profile = await graphql({ schema, source: `{ getUserById(id:"${other.id}") { entitlements } }`, contextValue: { user } });
  expect(profile.data.getUserById.entitlements).toEqual([]);
  const read = async () => (await graphql({ schema, source: '{ appFeatures { subscriptions printInterest } plans { code monthlyMinor yearlyMinor studentMonthlyMinor trialDays onSale } }', contextValue: {} })).data;
  const closed = await read();
  expect(closed.appFeatures).toEqual({ subscriptions: false, printInterest: false });
  expect(closed.plans.map(plan => plan.onSale)).toEqual([false, false, false, false]);
  const open = await onSale(read);
  expect(open.plans[0]).toEqual({ code: 'READER', monthlyMinor: 4900, yearlyMinor: 44900, studentMonthlyMinor: 2900, trialDays: 7, onSale: true });
  expect(open.plans.map(plan => plan.onSale)).toEqual([true, true, true, true]);
});

test('the package preview shows packages without a sale, a right or a payment', async () => {
  const user = await member(), before = await rights(user);
  const read = async () => (await graphql({ schema, source: '{ appFeatures { subscriptions packagePreview } plans { onSale } }', contextValue: {} })).data;
  expect((await read()).appFeatures).toEqual({ subscriptions: false, packagePreview: false });
  process.env.PACKAGE_PREVIEW_ENABLED = 'true';
  try {
    const shown = await read();
    expect(shown.appFeatures).toEqual({ subscriptions: false, packagePreview: true });
    expect(shown.plans.map(plan => plan.onSale)).toEqual([false, false, false, false]);
    expect(await rights(user)).toEqual(before);
    const invoice = 'invoice: { type: INDIVIDUAL, name: "Ada Yazar", address: "Örnek Mahallesi 1, Ankara" }';
    const refused = await graphql({ schema, source: `mutation { startSubscription(plan: READER, period: MONTHLY, consents: [], ${invoice}) { url } }`, contextValue: { user } });
    expect(refused.errors[0].extensions.code).toBe('FEATURE_DISABLED');
    // Production starts with the preview, and still refuses the sale itself.
    expect(subscriptionConfigProblems({ NODE_ENV: 'production', PACKAGE_PREVIEW_ENABLED: 'true' })).toEqual([]);
    expect(subscriptionConfigProblems({ NODE_ENV: 'production', PACKAGE_PREVIEW_ENABLED: 'true', SUBSCRIPTIONS_ENABLED: 'true' })).toHaveLength(1);
    // A real sale replaces the preview.
    expect((await onSale(read)).appFeatures).toEqual({ subscriptions: true, packagePreview: false });
  } finally { delete process.env.PACKAGE_PREVIEW_ENABLED; }
});
