import { jest } from '@jest/globals';
import { graphql } from 'graphql';
import schema from '../src/graphql/schema.js';
import { connect, clearDatabase, closeDatabase } from './db.js';
import { buy, buyer, consents, DAY, invoice, member, subscription as stored, tokenOf } from './subscriptionFixtures.js';
import Subscription from '../src/models/subscription.js';
import SubscriptionCheckout from '../src/models/subscriptionCheckout.js';
import SubscriptionEvent from '../src/models/subscriptionEvent.js';
import StudentVerification from '../src/models/studentVerification.js';
import AdminAudit from '../src/models/adminAudit.js';
import * as service from '../src/services/subscriptionService.js';
import * as entitlements from '../src/services/entitlementService.js';
import { addPeriod, fakeBank } from '../src/services/payments/fakeProvider.js';
import { deactivateAccount, eraseLinkedRecords } from '../src/services/userService.js';
import { PLANS } from '../src/config/plans.js';

let now, user;
beforeAll(async () => { process.env.SUBSCRIPTIONS_ENABLED = 'true'; await connect(); await Promise.all([Subscription, SubscriptionCheckout, SubscriptionEvent].map(model => model.init())); });
afterAll(async () => { delete process.env.SUBSCRIPTIONS_ENABLED; await closeDatabase(); });
beforeEach(async () => { jest.spyOn(console, 'error').mockImplementation(() => {}); now = new Date(); fakeBank.reset(); fakeBank.setClock(() => now); user = await buyer(); });
afterEach(async () => { jest.restoreAllMocks(); await clearDatabase(); });

const pass = days => { now = new Date(now.getTime() + days * DAY); };
const hour = async () => { await service.reconcileDue({ now }); await service.expireDue({ now }); };
const reload = item => Subscription.findById(item._id);
const has = (key = 'READER_GOALS', who = user) => entitlements.has(who._id, key, { now });
const start = (choice = {}, who = user) => service.startSubscription({ user: who }, { plan: 'READER', period: 'MONTHLY', consents: consents(), invoice, ...choice }, { now });
const code = promise => promise.then(() => null, error => error.extensions?.code);
const events = async item => (await SubscriptionEvent.find({ subscriptionId: item._id }).sort({ _id: 1 })).map(event => event.type);
const used = { trialEndsAt: null, open: false, status: 'EXPIRED', currentPeriodEnd: new Date(Date.now() - 90 * DAY) };

describe('buying', () => {
  test('the first purchase is a seven day trial that opens the rights without a charge', async () => {
    const { checkout, subscription } = await buy(user, {}, { now });
    expect(checkout).toMatchObject({ state: 'COMPLETED', amountMinor: 4900, trial: true });
    expect(subscription).toMatchObject({ status: 'TRIALING', plan: 'READER', period: 'MONTHLY', priceMinor: 4900, provider: 'FAKE', open: true });
    expect(subscription.trialEndsAt.getTime()).toBe(now.getTime() + 7 * DAY);
    expect(subscription.currentPeriodEnd).toEqual(subscription.trialEndsAt);
    expect(await has()).toBe(true);
    expect(await events(subscription)).toEqual(['TRIAL_STARTED']);
  });

  test('the trial is given once per member and package', async () => {
    await stored(user, 'READER', used);
    const { subscription } = await buy(user, {}, { now });
    expect(subscription).toMatchObject({ status: 'ACTIVE', trialEndsAt: null });
    expect(subscription.currentPeriodEnd).toEqual(addPeriod(now, 'MONTHLY'));
    expect(await events(subscription)).toEqual(['STARTED', 'PAYMENT']);
    expect((await buy(user, { plan: 'HOST' }, { now })).subscription.status).toBe('TRIALING');
    expect(await service.availableTrials({ user })).toEqual(['AUTHOR', 'BUNDLE']);
  });

  test('both consents are stored with their version and time, and the invoice with them', async () => {
    const { subscription } = await buy(user, { invoice: { type: 'COMPANY', name: 'Örnek Yayıncılık Ltd.', address: 'Örnek Mahallesi 1, Ankara', taxId: '1234567890' } }, { now });
    expect(subscription.consents.map(item => item.type)).toEqual(['PRE_INFORMATION', 'WITHDRAWAL_WAIVER']);
    for (const item of subscription.consents) { expect(item.version).toMatch(/^taslak-/); expect(item.at).toEqual(now); }
    expect(subscription.invoice).toMatchObject({ type: 'COMPANY', name: 'Örnek Yayıncılık Ltd.', taxId: '1234567890' });
  });

  test.each([
    ['one consent box is empty', () => ({ consents: consents().slice(0, 1) }), 'CONSENT_REQUIRED'],
    ['the accepted text is an older version', () => ({ consents: consents().map(item => ({ ...item, version: 'eski' })) }), 'CONSENT_OUTDATED'],
    ['the student price is asked for another package', () => ({ plan: 'AUTHOR', variant: 'STUDENT' }), 'BAD_USER_INPUT'],
    ['the student price is asked for a year', () => ({ period: 'YEARLY', variant: 'STUDENT' }), 'BAD_USER_INPUT'],
    ['the student price is asked without a verified school address', () => ({ variant: 'STUDENT' }), 'STUDENT_REQUIRED'],
    ['the bundle has no student price', () => ({ plan: 'BUNDLE', variant: 'STUDENT' }), 'BAD_USER_INPUT'],
    ['the company has no tax number', () => ({ invoice: { ...invoice, type: 'COMPANY' } }), 'BAD_USER_INPUT'],
    ['the address is missing', () => ({ invoice: { ...invoice, address: '' } }), 'BAD_USER_INPUT'],
  ])('refuses when %s', async (_, choice, expected) => {
    expect(await code(start(choice()))).toBe(expected);
    expect(await SubscriptionCheckout.countDocuments()).toBe(0);
  });

  test('a real birth date and 18 years are needed', async () => {
    expect(await code(start({}, await member({ birthDate: '2000-01-01', birthDateSource: 'DEFAULT' })))).toBe('BIRTH_DATE_REQUIRED');
    expect(await code(start({}, await member()))).toBe('BIRTH_DATE_REQUIRED');
    expect(await code(start({}, await buyer({ birthDate: `${now.getUTCFullYear() - 16}-01-01` })))).toBe('ADULT_REQUIRED');
  });

  test('nothing can be bought while the flag is off or a package is already open', async () => {
    delete process.env.SUBSCRIPTIONS_ENABLED;
    try { expect(await code(start())).toBe('FEATURE_DISABLED'); } finally { process.env.SUBSCRIPTIONS_ENABLED = 'true'; }
    await buy(user, {}, { now });
    expect(await code(start())).toBe('ALREADY_SUBSCRIBED');
    await stored(await buyer(), 'BUNDLE');
    const local = await buyer(); await stored(local, 'BUNDLE');
    expect(await code(start({}, local))).toBe('ALREADY_SUBSCRIBED');
  });

  test('a verified student pays the student price', async () => {
    await stored(user, 'READER', used);
    await StudentVerification.create({ userId: user._id, emailHash: 'x', verifiedAt: now, expiresAt: new Date(now.getTime() + DAY) });
    const { subscription } = await buy(user, { variant: 'STUDENT' }, { now });
    expect(subscription).toMatchObject({ priceMinor: 2900, priceVariant: 'STUDENT', status: 'ACTIVE' });
  });

  test('a refused card opens nothing', async () => {
    const { checkout } = await buy(user, {}, { now, result: 'FAILED' });
    expect(checkout.state).toBe('FAILED');
    expect(await Subscription.countDocuments()).toBe(0);
    expect(await has()).toBe(false);
  });

  test('when the provider is down no half purchase is left behind', async () => {
    fakeBank.setOffline(true);
    expect(await code(start())).toBe('PROVIDER_UNAVAILABLE');
    expect(await SubscriptionCheckout.countDocuments()).toBe(0);
  });

  test.each([
    ['another plan', { priceKey: 'HOST_MONTHLY_STANDARD' }, 'PLAN'],
    ['another period', { priceKey: 'READER_YEARLY_STANDARD' }, 'PLAN'],
    ['another amount', { amountMinor: 100 }, 'AMOUNT'],
  ])('a payment for %s opens nothing, stops the charges and waits for an administrator', async (_, changes, problem) => {
    await stored(user, 'READER', used);
    const { checkout } = await buy(user, {}, { now, changes });
    expect(checkout).toMatchObject({ state: 'MISMATCH', problem });
    expect(checkout.deleteAt).toBeUndefined();
    expect(await has()).toBe(false);
    expect(await Subscription.countDocuments({ open: true })).toBe(0);
    expect(fakeBank.record(checkout.providerSubscription).status).toBe('CANCELED');
    const admin = await member({ role: 'ADMIN' });
    const issues = await service.subscriptionIssues({ user: admin });
    expect(issues.checkouts).toEqual([expect.objectContaining({ id: checkout.id, problem, amountMinor: 4900 })]);
    expect(await code(service.subscriptionIssues({ user }))).toBe('FORBIDDEN');
    await service.closeSubscriptionIssue({ user: admin }, { id: checkout.id, reason: 'İade panelden yapıldı' });
    expect((await service.subscriptionIssues({ user: admin })).total).toBe(0);
    expect(await AdminAudit.countDocuments({ action: 'SUBSCRIPTION_ISSUE_CLOSE' })).toBe(1);
  });

  test('two paid pages for one package open it once; the second is stopped and reported', async () => {
    const tokens = [];
    for (let count = 0; count < 2; count++) tokens.push(await tokenOf((await start()).url));
    for (const token of tokens) fakeBank.decide(token, 'SUCCESS');
    const finished = [];
    for (const token of tokens) finished.push(await service.finishCheckout(await service.checkoutByToken(token), { now }));
    expect(finished.map(item => [item.state, item.problem])).toEqual([['COMPLETED', null], ['MISMATCH', 'DUPLICATE']]);
    expect(await Subscription.countDocuments({ open: true })).toBe(1);
  });

  test('the same return handled at the same moment creates one subscription', async () => {
    const token = await tokenOf((await start()).url); fakeBank.decide(token, 'SUCCESS');
    const checkouts = await Promise.all([1, 2, 3].map(() => service.checkoutByToken(token)));
    const results = await Promise.all(checkouts.map(checkout => service.finishCheckout(checkout, { now })));
    expect(results.map(item => item.state)).toEqual(['COMPLETED', 'COMPLETED', 'COMPLETED']);
    expect(await Subscription.countDocuments()).toBe(1);
    expect(await SubscriptionEvent.countDocuments({ type: 'TRIAL_STARTED' })).toBe(1);
  });

  test('the payment page opens once and only in time', async () => {
    const { url } = await start(), key = url.split('/').at(-1);
    expect(await service.openCheckoutPage('0'.repeat(64), { now })).toBeNull();
    expect((await service.openCheckoutPage(key, { now })).content).toContain('sahte bir ödeme');
    expect(await service.openCheckoutPage(key, { now })).toBeNull();
    const late = (await start()).url.split('/').at(-1);
    expect(await service.openCheckoutPage(late, { now: new Date(now.getTime() + 31 * 60000) })).toBeNull();
  });
});

describe('time passes', () => {
  test('the trial turns into paid months, one payment each', async () => {
    const { subscription } = await buy(user, {}, { now });
    pass(7); await hour();
    let current = await reload(subscription);
    expect(current.status).toBe('ACTIVE');
    expect(current.currentPeriodEnd).toEqual(addPeriod(subscription.trialEndsAt, 'MONTHLY'));
    for (let month = 0; month < 3; month++) { now = new Date(current.currentPeriodEnd); await hour(); await hour(); current = await reload(subscription); expect(await has()).toBe(true); }
    expect(await events(subscription)).toEqual(['TRIAL_STARTED', 'PAYMENT', 'PAYMENT', 'PAYMENT', 'PAYMENT']);
  });

  test('a renewal nobody told us about is found by the job; the rights never close in between', async () => {
    await stored(user, 'READER', used);
    const { subscription } = await buy(user, {}, { now });
    now = new Date(subscription.currentPeriodEnd.getTime() + 3600000);
    expect(await has()).toBe(true);
    fakeBank.setOffline(true); await hour();
    expect(await has()).toBe(true);
    fakeBank.setOffline(false); await hour();
    expect((await reload(subscription)).currentPeriodEnd > now).toBe(true);
  });

  test('a declined renewal keeps the rights three days, then closes them and stops the charges', async () => {
    await stored(user, 'READER', used);
    const { subscription } = await buy(user, {}, { now });
    fakeBank.decline(subscription.providerRefs.subscription);
    now = new Date(subscription.currentPeriodEnd); await hour();
    expect((await reload(subscription)).status).toBe('PAST_DUE');
    pass(2.9); await hour(); expect(await has()).toBe(true);
    pass(0.2); expect(await has()).toBe(false);
    await hour();
    expect(await reload(subscription)).toMatchObject({ status: 'EXPIRED', open: false, providerCancelPending: false });
    expect(fakeBank.record(subscription.providerRefs.subscription).status).toBe('CANCELED');
    expect(await events(subscription)).toEqual(['STARTED', 'PAYMENT', 'PAYMENT_FAILED', 'EXPIRED']);
  });

  test('a declined payment can be tried again', async () => {
    await stored(user, 'READER', used);
    const { subscription } = await buy(user, {}, { now });
    fakeBank.decline(subscription.providerRefs.subscription);
    now = new Date(subscription.currentPeriodEnd.getTime() + 1000); await hour();
    expect(await code(service.retrySubscriptionPayment({ user }, subscription.id, { now }))).toBe('PAYMENT_FAILED');
    fakeBank.decline(subscription.providerRefs.subscription, false);
    expect(await service.retrySubscriptionPayment({ user }, subscription.id, { now })).toMatchObject({ status: 'ACTIVE', canRetryPayment: false });
    expect(await code(service.retrySubscriptionPayment({ user }, subscription.id, { now }))).toBe('CONFLICT');
  });

  test('an older answer never takes back a newer period', async () => {
    await stored(user, 'READER', used);
    const { subscription } = await buy(user, {}, { now });
    const far = new Date(now.getTime() + 200 * DAY);
    await Subscription.updateOne({ _id: subscription._id }, { currentPeriodEnd: far });
    fakeBank.decline(subscription.providerRefs.subscription); pass(32);
    await service.reconcile(subscription, { now });
    expect(await reload(subscription)).toMatchObject({ status: 'ACTIVE', currentPeriodEnd: far });
  });

  test('a renewal with another amount extends nothing', async () => {
    await stored(user, 'READER', used);
    const { subscription } = await buy(user, {}, { now });
    fakeBank.record(subscription.providerRefs.subscription).amountMinor = 1;
    now = new Date(subscription.currentPeriodEnd); await hour();
    expect((await reload(subscription)).currentPeriodEnd).toEqual(subscription.currentPeriodEnd);
    pass(4); expect(await has()).toBe(false);
    expect(await events(subscription)).toContain('PROBLEM');
  });

  test('a checkout whose browser never came back is finished by the job, an abandoned one fails', async () => {
    const paid = await tokenOf((await start()).url), abandoned = await tokenOf((await start({ plan: 'HOST' })).url);
    fakeBank.decide(paid, 'SUCCESS'); await hour();
    expect((await service.checkoutByToken(paid)).state).toBe('COMPLETED');
    expect((await service.checkoutByToken(abandoned)).state).toBe('PENDING');
    pass(1); await hour();
    expect((await service.checkoutByToken(abandoned)).state).toBe('FAILED');
  });
});

describe('canceling and starting again', () => {
  test('one step cancels: no more charges, rights until the end of the period', async () => {
    await stored(user, 'READER', used);
    const { subscription } = await buy(user, {}, { now });
    const canceled = await service.cancelSubscription({ user }, subscription.id, { now });
    expect(canceled).toMatchObject({ status: 'CANCELED', renewsAt: null, accessEndsAt: subscription.currentPeriodEnd });
    expect(fakeBank.record(subscription.providerRefs.subscription).status).toBe('CANCELED');
    expect(await code(service.cancelSubscription({ user }, subscription.id, { now }))).toBe('CONFLICT');
    now = new Date(subscription.currentPeriodEnd.getTime() - 1000); await hour(); expect(await has()).toBe(true);
    pass(1); await hour(); expect(await has()).toBe(false);
    expect((await reload(subscription)).status).toBe('EXPIRED');
    expect(await events(subscription)).toEqual(['STARTED', 'PAYMENT', 'CANCELED', 'EXPIRED']);
  });

  test('a cancellation the provider did not take is kept, shown to administrators and sent again', async () => {
    const { subscription } = await buy(user, {}, { now });
    fakeBank.setOffline(true);
    expect((await service.cancelSubscription({ user }, subscription.id, { now })).status).toBe('CANCELED');
    expect(await reload(subscription)).toMatchObject({ providerCancelPending: true, providerCancelError: 'PROVIDER_UNAVAILABLE' });
    expect((await service.subscriptionIssues({ user: await member({ role: 'ADMIN' }) })).cancellations).toHaveLength(1);
    fakeBank.setOffline(false); await hour();
    expect(await reload(subscription)).toMatchObject({ status: 'CANCELED', providerCancelPending: false, providerCancelError: null });
    expect(fakeBank.record(subscription.providerRefs.subscription).status).toBe('CANCELED');
  });

  test('nobody can touch another member\'s subscription', async () => {
    const { subscription } = await buy(user, {}, { now }), other = { user: await buyer() };
    for (const attempt of [() => service.cancelSubscription(other, subscription.id), () => service.retrySubscriptionPayment(other, subscription.id), () => service.resumeSubscription(other, { id: subscription.id, consents: consents(), invoice })]) expect(await code(attempt())).toBe('NOT_FOUND');
    expect(await service.mySubscriptions(other)).toEqual([]);
  });

  test('starting again asks for the card again and adds the paid days that are left', async () => {
    await stored(user, 'READER', used);
    const { subscription } = await buy(user, {}, { now });
    pass(10); await service.cancelSubscription({ user }, subscription.id, { now });
    const left = Math.ceil((subscription.currentPeriodEnd - now) / DAY - 1e-6);
    const { url, trial } = await service.resumeSubscription({ user }, { id: subscription.id, consents: consents(), invoice }, { now });
    expect(trial).toBe(false);
    const token = await tokenOf(url); fakeBank.decide(token, 'SUCCESS');
    const next = await Subscription.findById((await service.finishCheckout(await service.checkoutByToken(token), { now })).subscriptionId);
    expect(next).toMatchObject({ status: 'ACTIVE', creditDays: left });
    expect(await reload(subscription)).toMatchObject({ open: false, status: 'EXPIRED' });
    await service.cancelSubscription({ user }, next.id, { now });
    now = new Date(next.currentPeriodEnd.getTime() + (left - 0.5) * DAY); await hour(); expect(await has()).toBe(true);
    pass(1); await hour(); expect(await has()).toBe(false);
  });

  test('trial days are worth nothing when starting again', async () => {
    const { subscription } = await buy(user, {}, { now });
    await service.cancelSubscription({ user }, subscription.id, { now });
    const { subscription: next } = await buy(user, {}, { now });
    expect(next).toMatchObject({ status: 'ACTIVE', creditDays: 0, trialEndsAt: null });
  });

  test('moving to the bundle turns the value of the paid days into bundle days and ends the single packages', async () => {
    const half = new Date(now.getTime() + 15 * DAY);
    const reader = await stored(user, 'READER', { currentPeriodEnd: half });
    const host = await stored(user, 'HOST', { status: 'TRIALING', trialEndsAt: half, currentPeriodEnd: half });
    const checkout = await SubscriptionCheckout.create({ userId: user._id, plan: 'BUNDLE', period: 'MONTHLY', variant: 'STANDARD', amountMinor: PLANS.BUNDLE.prices.MONTHLY, trial: false, provider: 'FAKE', pageKeyHash: 'x', expiresAt: now });
    const { fakeProvider } = await import('../src/services/payments/fakeProvider.js');
    checkout.token = (await fakeProvider.startCheckout({ checkoutId: checkout.id, priceKey: 'BUNDLE_MONTHLY_STANDARD' })).token; await checkout.save();
    fakeBank.decide(checkout.token, 'SUCCESS');
    const bundle = await Subscription.findById((await service.finishCheckout(checkout, { now })).subscriptionId);
    // 15 days × 49 TL ÷ 179 TL, rounded up in the member's favour; the trial adds nothing.
    expect(bundle).toMatchObject({ plan: 'BUNDLE', status: 'ACTIVE', creditDays: 5 });
    for (const item of [reader, host]) expect(await reload(item)).toMatchObject({ open: false, status: 'EXPIRED' });
    expect(await has('EARLY_ACCESS')).toBe(true);
  });
});

describe('accounts', () => {
  test('deleting the account stops the charges and cuts the link to the person', async () => {
    const { subscription } = await buy(user, {}, { now });
    fakeBank.setOffline(true); await eraseLinkedRecords(user._id);
    expect(await reload(subscription)).toMatchObject({ userId: null, open: false, priceMinor: 4900, providerCancelPending: true, invoice: { name: '', address: '', taxId: '' } });
    fakeBank.setOffline(false); await hour();
    expect(fakeBank.record(subscription.providerRefs.subscription).status).toBe('CANCELED');
    expect(await SubscriptionCheckout.countDocuments()).toBe(0);
  });

  test('a frozen account is not renewed', async () => {
    const { subscription } = await buy(user, {}, { now });
    await deactivateAccount(user._id);
    expect((await reload(subscription)).status).toBe('CANCELED');
  });
});

test('the schema covers the whole path and shows no provider or card detail', async () => {
  const run = (source, variableValues) => graphql({ schema, source, variableValues, contextValue: { user } });
  const documents = (await run('{ purchaseDocuments { type version title body } }')).data.purchaseDocuments;
  expect(documents.every(item => item.body.startsWith('TODO(HUKUK)'))).toBe(true);
  const started = await run('mutation($c:[ConsentInput!]!,$i:InvoiceInput!){ startSubscription(plan:READER,period:MONTHLY,consents:$c,invoice:$i){ url amountMinor trial } }', { c: documents.map(({ type, version }) => ({ type, version })), i: invoice });
  expect(started.errors).toBeUndefined();
  const token = await tokenOf(started.data.startSubscription.url); fakeBank.decide(token, 'SUCCESS'); await service.finishCheckout(await service.checkoutByToken(token), { now });
  const mine = await run('{ mySubscriptions { id plan status renewsAt accessEndsAt events { type } } availableTrials }');
  expect(mine.errors).toBeUndefined();
  expect(mine.data.mySubscriptions).toEqual([expect.objectContaining({ plan: 'READER', status: 'TRIALING', events: [{ type: 'TRIAL_STARTED' }] })]);
  expect(Object.keys(schema.getType('PackageSubscription').getFields()).filter(name => /provider|token|card|consent|invoice/i.test(name))).toEqual([]);
  const canceled = await run('mutation($id:ID!){ cancelSubscription(id:$id){ status } }', { id: mine.data.mySubscriptions[0].id });
  expect(canceled.data.cancelSubscription.status).toBe('CANCELED');
});
