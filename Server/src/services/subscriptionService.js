// A member's packages from purchase to expiry. Rights themselves are decided in entitlementService.
//
// Three rules hold everything together:
// 1. The provider is always asked; what a browser or a notification says only tells us when to ask.
// 2. A period only moves forward, and only for a payment whose plan, amount and currency match ours.
// 3. Every provider fact is stored under its own unique event id, so hearing it again changes nothing.
import { createHash, randomBytes } from 'node:crypto';
import Subscription from '../models/subscription.js';
import SubscriptionCheckout from '../models/subscriptionCheckout.js';
import SubscriptionEvent from '../models/subscriptionEvent.js';
import StudentVerification from '../models/studentVerification.js';
import User from '../models/user.js';
import AdminAudit from '../models/adminAudit.js';
import { featureEnabled } from '../config/environment.js';
import { LEGAL_DOCUMENTS, PURCHASE_CONSENTS } from '../config/legalVersions.js';
import { PERIODS, PLANS, PRICE_VARIANTS, priceOf } from '../config/plans.js';
import { requireAdmin } from '../utils/adminAccess.js';
import { actor, fail, id, page as pageNumber, text, transact } from '../utils/serviceGuards.js';
import { requireAdult } from './birthDateService.js';
import { serverUrl } from '../utils/serverUrl.js';
import { accessEndsAt, DAY_MS, givesAccess } from './entitlementService.js';
import { paymentProvider, priceKey } from './payments/index.js';
import { moveToStandard, studentTerms } from './studentPriceService.js';
import { record } from './subscriptionEvents.js';

const PAGE_MINUTES = 30;
// Long enough for the slowest answer about a payment page that was opened at the last minute.
const CHECKOUT_FINAL_MS = 2 * 3600000;
const CHECKOUT_KEEP_MS = 7 * DAY_MS;
const PAGE_SIZE = 20;
const BATCH = 100;
const digest = value => createHash('sha256').update(value).digest('hex');
const ready = () => Promise.all([Subscription, SubscriptionCheckout, SubscriptionEvent].map(model => model.init()));
const renews = subscription => ['TRIALING', 'ACTIVE'].includes(subscription.status);

// ── Buying ───────────────────────────────────────────────────────────────────

function readConsents(consents, now) {
  return PURCHASE_CONSENTS.map(type => {
    const given = consents?.find(item => item.type === type);
    if (!given) throw fail('Devam etmek için iki onay kutusunu da işaretle.', 'CONSENT_REQUIRED');
    if (given.version !== LEGAL_DOCUMENTS[type].version) throw fail('Metinler güncellendi. Sayfayı yenileyip yeniden oku.', 'CONSENT_OUTDATED');
    return { type, version: given.version, at: now };
  });
}
// TODO(MUHASEBE): no e-invoice is issued here; these fields are only stored with the purchase.
function readInvoice(invoice) {
  const type = invoice?.type || 'INDIVIDUAL', company = type === 'COMPANY';
  const taxId = (invoice?.taxId || '').trim();
  if (company && !/^\d{10,11}$/.test(taxId)) throw fail('Vergi numarası 10, şahıs şirketinde 11 haneli olmalı.');
  return { type, name: text(invoice?.name, company ? 'Şirket unvanı' : 'Ad soyad', 2, 160), address: text(invoice?.address, 'Fatura adresi', 10, 500), taxId: company ? taxId : '' };
}
export const trialAvailable = async (userId, plan) => !await Subscription.exists({ userId, plan });

export async function availableTrials(context) {
  const user = await actor(context), used = await Subscription.distinct('plan', { userId: user._id });
  return Object.keys(PLANS).filter(plan => PLANS[plan].onSale && !used.includes(plan));
}

async function checkPurchase(user, { plan, period, variant }, now) {
  if (!featureEnabled('subscriptions')) throw fail('Paketler henüz satışta değil.', 'FEATURE_DISABLED');
  if (!Object.hasOwn(PLANS, plan) || !PERIODS.includes(period) || !PRICE_VARIANTS.includes(variant)) throw fail('Geçerli bir paket ve ödeme dönemi seç.');
  if (!PLANS[plan].onSale) throw fail('Bu paket henüz satışta değil.', 'FEATURE_DISABLED');
  const amountMinor = priceOf(plan, period, variant);
  if (amountMinor === null) throw fail('Öğrenci fiyatı yalnız aylık Okur paketinde var.');
  requireAdult(user, undefined, now);
  if (variant === 'STUDENT' && !await StudentVerification.exists({ userId: user._id, verifiedAt: { $ne: null }, expiresAt: { $gt: now } })) throw fail('Öğrenci fiyatı için önce okul e-postanı doğrula.', 'STUDENT_REQUIRED');
  const open = (await Subscription.find({ userId: user._id, open: true })).filter(item => givesAccess(item, now));
  if (open.some(item => item.plan === plan && renews(item))) throw fail('Bu paket zaten açık.', 'ALREADY_SUBSCRIBED');
  if (plan !== 'BUNDLE' && open.some(item => item.plan === 'BUNDLE')) throw fail('Betik Yerlisi paketin bu paketi zaten içeriyor. Süresi bitince tekil paket alabilirsin.', 'ALREADY_SUBSCRIBED');
  return amountMinor;
}

/** Opens a payment page. The price comes from plans.js, never from the caller. */
export async function startSubscription(context, { plan, period, variant = 'STANDARD', consents, invoice }, { now = new Date() } = {}) {
  await ready();
  const user = await actor(context);
  const amountMinor = await checkPurchase(user, { plan, period, variant }, now);
  const pageKey = randomBytes(32).toString('hex'), trial = await trialAvailable(user._id, plan), provider = paymentProvider();
  const checkout = new SubscriptionCheckout({ userId: user._id, plan, period, variant, amountMinor, trial, consents: readConsents(consents, now), invoice: readInvoice(invoice),
    provider: provider.name, pageKeyHash: digest(pageKey), expiresAt: new Date(now.getTime() + PAGE_MINUTES * 60000), deleteAt: new Date(now.getTime() + CHECKOUT_KEEP_MS) });
  await checkout.save();
  try {
    const page = await provider.startCheckout({ checkoutId: checkout.id, priceKey: priceKey(checkout), callbackUrl: serverUrl('/api/subscriptions/callback'),
      buyer: { name: checkout.invoice.name, email: user.email, address: checkout.invoice.address } });
    Object.assign(checkout, { token: page.token, pageContent: page.pageContent });
    await checkout.save();
  } catch (error) { await SubscriptionCheckout.deleteOne({ _id: checkout._id, token: { $exists: false } }); throw error; }
  return { url: serverUrl(`/api/subscriptions/checkout/${pageKey}`), amountMinor, trial };
}

/** The payment page, once: a copied or reopened address shows nothing. */
export async function openCheckoutPage(pageKey, { now = new Date() } = {}) {
  if (!/^[a-f0-9]{64}$/.test(pageKey || '')) return null;
  const checkout = await SubscriptionCheckout.findOneAndUpdate({ pageKeyHash: digest(pageKey), state: 'PENDING', expiresAt: { $gt: now }, pageContent: { $type: 'string' } },
    { $unset: { pageContent: 1 } }, { returnDocument: 'before' });
  return checkout && { content: checkout.pageContent, sources: paymentProvider(checkout.provider).pageSources };
}

/** The provider's answer must be about the very price we asked for. */
function mismatch(expectedKey, amountMinor, snapshot) {
  if (snapshot.priceKey !== expectedKey) return 'PLAN';
  return snapshot.orders.some(order => order.status === 'PAID' && (order.amountMinor !== amountMinor || order.currency !== 'TRY')) ? 'AMOUNT' : null;
}
// The provider's periods can start a few seconds or hours off ours.
const TOLERANCE_MS = DAY_MS;
const latestPaid = snapshot => snapshot.orders.filter(order => order.status === 'PAID' && order.startAt && order.endAt).sort((a, b) => b.endAt - a.endAt)[0];

/** Paid time left, in days, without the trial and without the grace for a late payment. */
function paidDaysLeft(subscription, now) {
  const trial = subscription.trialEndsAt && subscription.currentPeriodEnd <= subscription.trialEndsAt;
  const left = subscription.status === 'PAST_DUE' ? 0 : Math.max(0, subscription.currentPeriodEnd - now) / DAY_MS;
  const creditStart = Math.max(subscription.currentPeriodEnd, now);
  const credit = Math.max(0, subscription.currentPeriodEnd.getTime() + subscription.creditDays * DAY_MS - creditStart) / DAY_MS;
  return (trial ? 0 : left) + credit;
}
const pricePerDay = ({ priceMinor, period }) => priceMinor / (period === 'YEARLY' ? 365 : 30);
/** What the replaced packages are still worth, as days of the new one. */
function creditFrom(replaced, bought, now) {
  return Math.max(0, Math.ceil(replaced.reduce((days, item) => days + paidDaysLeft(item, now) * (item.plan === bought.plan ? 1 : pricePerDay(item) / pricePerDay(bought)), 0) - 1e-6));
}

async function refuse(checkout, problem, snapshotRef) {
  const taken = await SubscriptionCheckout.findOneAndUpdate({ _id: checkout._id, state: 'PENDING' }, { $set: { state: 'MISMATCH', problem, providerSubscription: snapshotRef }, $unset: { deleteAt: 1, pageContent: 1 } }, { returnDocument: 'after' });
  if (!taken) return SubscriptionCheckout.findById(checkout._id);
  console.error('SUBSCRIPTION_CHECKOUT_MISMATCH', problem);
  // Stop later charges. An administrator sees the record and returns the first one at the provider.
  await paymentProvider(checkout.provider).cancel(snapshotRef).catch(() => console.error('SUBSCRIPTION_MISMATCH_CANCEL_FAILED'));
  return taken;
}

/** Asks the provider how a checkout ended and, if it was paid, opens the package. Safe to call any number of times. */
export async function finishCheckout(checkout, { now = new Date() } = {}) {
  if (checkout.state !== 'PENDING' || !checkout.token) return checkout;
  const provider = paymentProvider(checkout.provider), answer = await provider.retrieveCheckout(checkout.token);
  if (answer.state !== 'SUCCESS') {
    if (answer.state !== 'FAILED' && now - checkout.createdAt < CHECKOUT_FINAL_MS) return checkout;
    return await SubscriptionCheckout.findOneAndUpdate({ _id: checkout._id, state: 'PENDING' }, { $set: { state: 'FAILED' }, $unset: { pageContent: 1 } }, { returnDocument: 'after' }) || SubscriptionCheckout.findById(checkout._id);
  }
  const snapshot = await provider.retrieveSubscription(answer.subscription);
  const problem = mismatch(priceKey(checkout), checkout.amountMinor, snapshot);
  if (problem) return refuse(checkout, problem, snapshot.ref);
  const paid = latestPaid(snapshot), trialing = checkout.trial && !paid;
  // Paid according to the form, but the payment itself is not there yet: ask again later, for a day.
  if (!paid && !(trialing && snapshot.trialEndsAt)) return now - checkout.createdAt < DAY_MS ? checkout : refuse(checkout, 'UNPAID', snapshot.ref);
  try {
    const result = await transact(async session => {
      const user = await User.findOne({ _id: checkout.userId, isDeleted: false }).select('_id').session(session);
      if (!user) return 'ACCOUNT';
      const open = await Subscription.find({ userId: user._id, open: true, ...(checkout.plan === 'BUNDLE' ? {} : { plan: checkout.plan }) }).session(session);
      if (open.some(item => item.plan === checkout.plan && renews(item) && givesAccess(item, now))) return 'DUPLICATE';
      const locked = await SubscriptionCheckout.findOneAndUpdate({ _id: checkout._id, state: 'PENDING' }, { $set: { state: 'COMPLETED', providerSubscription: snapshot.ref }, $unset: { deleteAt: 1, pageContent: 1 } }, { returnDocument: 'after', session });
      if (!locked) return null;
      const bought = { plan: checkout.plan, period: checkout.period, priceMinor: checkout.amountMinor };
      for (const item of open) {
        await Subscription.updateOne({ _id: item._id }, { $set: { open: false, status: 'EXPIRED', ...(item.status === 'CANCELED' ? {} : { providerCancelPending: true }) } }, { session });
        await record({ eventId: `${item.id}:REPLACED`, subscriptionId: item._id, type: 'REPLACED' }, session);
      }
      const [subscription] = await Subscription.create([{ ...bought, userId: user._id, priceVariant: checkout.variant, status: trialing ? 'TRIALING' : 'ACTIVE',
        currentPeriodStart: paid?.startAt || snapshot.startedAt || now, currentPeriodEnd: paid?.endAt || snapshot.trialEndsAt, trialEndsAt: checkout.trial ? snapshot.trialEndsAt : null,
        creditDays: creditFrom(open, bought, now), provider: checkout.provider, providerRefs: { subscription: snapshot.ref, customer: snapshot.customer }, consents: checkout.consents, invoice: checkout.invoice, reconciledAt: now }], { session });
      await SubscriptionCheckout.updateOne({ _id: checkout._id }, { $set: { subscriptionId: subscription._id } }, { session });
      await record({ eventId: `${subscription.id}:STARTED`, subscriptionId: subscription._id, type: trialing ? 'TRIAL_STARTED' : 'STARTED', periodStart: subscription.currentPeriodStart, periodEnd: subscription.currentPeriodEnd }, session);
      if (paid) await record({ eventId: `order:${paid.ref}:PAID`, subscriptionId: subscription._id, type: 'PAYMENT', amountMinor: paid.amountMinor, periodStart: paid.startAt, periodEnd: paid.endAt }, session);
      return null;
    });
    if (result) return refuse(checkout, result, snapshot.ref);
  } catch (error) { if (error.code !== 11000) throw error; }
  const finished = await SubscriptionCheckout.findById(checkout._id);
  if (finished?.state === 'COMPLETED') await sendProviderCancellations({ userId: checkout.userId });
  return finished;
}
export const checkoutByToken = token => (typeof token === 'string' && token.length > 0 && token.length <= 200 ? SubscriptionCheckout.findOne({ token }) : null);

// ── Living with it ───────────────────────────────────────────────────────────

/** Brings one record up to date with the provider. */
export async function reconcile(subscription, { now = new Date() } = {}) {
  const answer = await paymentProvider(subscription.provider).retrieveSubscription(subscription.providerRefs.subscription);
  // The move to the standard price reached the provider, but its answer never reached us.
  if (answer.status === 'UPGRADED' && subscription.priceVariant === 'STUDENT') return moveToStandard(subscription);
  // Payments from before a price change were made at the old price and are recorded already.
  const snapshot = { ...answer, orders: answer.orders.filter(order => !subscription.priceFrom || !order.startAt || order.startAt.getTime() + TOLERANCE_MS >= subscription.priceFrom.getTime()) };
  const key = [false, true].map(trial => priceKey({ plan: subscription.plan, period: subscription.period, variant: subscription.priceVariant, trial }));
  const problem = key.includes(snapshot.priceKey) ? mismatch(snapshot.priceKey, subscription.priceMinor, snapshot) : 'PLAN';
  if (problem) {
    // Nothing is extended; what was already paid stays until its own date.
    if (await record({ eventId: `${subscription.id}:PROBLEM:${problem}`, subscriptionId: subscription._id, type: 'PROBLEM' })) console.error('SUBSCRIPTION_MISMATCH', problem);
    return Subscription.findByIdAndUpdate(subscription._id, { $set: { reconciledAt: now } }, { returnDocument: 'after' });
  }
  const paid = latestPaid(snapshot);
  return transact(async session => {
    await Subscription.updateOne({ _id: subscription._id }, { $set: { reconciledAt: now } }, { session });
    for (const order of snapshot.orders) if (order.status !== 'WAITING') await record({ eventId: `order:${order.ref}:${order.status}`, subscriptionId: subscription._id, type: order.status === 'PAID' ? 'PAYMENT' : 'PAYMENT_FAILED', amountMinor: order.amountMinor, periodStart: order.startAt, periodEnd: order.endAt }, session);
    // The date in the filter is what keeps an older answer from taking back a newer period.
    if (paid) await Subscription.updateOne({ _id: subscription._id, open: true, currentPeriodEnd: { $lt: paid.endAt } }, { $set: { currentPeriodStart: paid.startAt, currentPeriodEnd: paid.endAt, 'providerRefs.failedOrder': null } }, { session });
    // A paid period makes a waiting record active again, but never one its owner has canceled.
    if (paid) await Subscription.updateOne({ _id: subscription._id, open: true, status: { $in: ['TRIALING', 'PAST_DUE'] }, currentPeriodEnd: paid.endAt }, { $set: { status: 'ACTIVE' } }, { session });
    const failed = snapshot.orders.filter(order => order.status === 'FAILED').at(-1);
    if (failed && (!paid || failed.startAt.getTime() + TOLERANCE_MS > paid.endAt.getTime())) {
      await Subscription.updateOne({ _id: subscription._id, open: true, status: { $in: ['TRIALING', 'ACTIVE'] }, currentPeriodEnd: { $lte: new Date(failed.startAt.getTime() + TOLERANCE_MS) } }, { $set: { status: 'PAST_DUE' } }, { session });
      await Subscription.updateOne({ _id: subscription._id, open: true, status: 'PAST_DUE' }, { $set: { 'providerRefs.failedOrder': failed.ref } }, { session });
    }
    if (['CANCELED', 'EXPIRED', 'UPGRADED'].includes(snapshot.status)) {
      const { modifiedCount } = await Subscription.updateOne({ _id: subscription._id, open: true, status: { $in: ['TRIALING', 'ACTIVE', 'PAST_DUE'] } }, { $set: { status: 'CANCELED', cancelAtPeriodEnd: true, canceledAt: now } }, { session });
      if (modifiedCount) await record({ eventId: `${subscription.id}:CANCELED`, subscriptionId: subscription._id, type: 'CANCELED' }, session);
    }
    return Subscription.findById(subscription._id).session(session);
  });
}

/** Tells the provider about cancellations it has not confirmed yet. A failure stays visible and is tried again every hour. */
export async function sendProviderCancellations(filter = {}) {
  for (const item of await Subscription.find({ ...filter, providerCancelPending: true }).sort({ updatedAt: 1 }).limit(BATCH)) {
    let error = null;
    try { await paymentProvider(item.provider).cancel(item.providerRefs.subscription); } catch (failure) { error = failure.extensions?.code || 'PROVIDER_UNAVAILABLE'; }
    await Subscription.updateOne({ _id: item._id }, { $set: { providerCancelPending: Boolean(error), providerCancelError: error } });
  }
}

async function cancel(filter, now) {
  const items = await Subscription.find({ ...filter, open: true, status: { $in: ['TRIALING', 'ACTIVE', 'PAST_DUE'] } });
  for (const item of items) {
    // Ours first: whatever happens at the provider, the member's decision is stored.
    const { modifiedCount } = await Subscription.updateOne({ _id: item._id, open: true, status: { $in: ['TRIALING', 'ACTIVE', 'PAST_DUE'] } }, { $set: { status: 'CANCELED', cancelAtPeriodEnd: true, canceledAt: now, providerCancelPending: true } });
    if (modifiedCount) await record({ eventId: `${item.id}:CANCELED`, subscriptionId: item._id, type: 'CANCELED' });
  }
  if (items.length) await sendProviderCancellations({ _id: { $in: items.map(item => item._id) } });
  return items.length;
}
async function own(context, subscriptionId) {
  const user = await actor(context);
  const subscription = await Subscription.findOne({ _id: id(subscriptionId), userId: user._id });
  if (!subscription) throw fail('Abonelik bulunamadı.', 'NOT_FOUND');
  return { user, subscription };
}

/** One step, no questions. Rights stay until the end of the paid period. */
export async function cancelSubscription(context, subscriptionId, { now = new Date() } = {}) {
  const { subscription } = await own(context, subscriptionId);
  if (!await cancel({ _id: subscription._id }, now)) throw fail('Bu abonelik zaten iptal edilmiş ya da bitmiş.', 'CONFLICT');
  return view(await Subscription.findById(subscription._id));
}
/** Starts the same package again with a new card; the paid days that are left are added. */
export async function resumeSubscription(context, { id: subscriptionId, consents, invoice }, options) {
  const { subscription } = await own(context, subscriptionId);
  if (!['CANCELED', 'PAST_DUE'].includes(subscription.status) || !givesAccess(subscription, options?.now)) throw fail('Bu abonelik yeniden başlatılamaz. Paketler sayfasından yeni bir abonelik başlatabilirsin.', 'CONFLICT');
  return startSubscription(context, { plan: subscription.plan, period: subscription.period, variant: subscription.priceVariant, consents, invoice }, options);
}
export async function retrySubscriptionPayment(context, subscriptionId, { now = new Date() } = {}) {
  const { subscription } = await own(context, subscriptionId);
  if (subscription.status !== 'PAST_DUE' || !subscription.open || !subscription.providerRefs.failedOrder) throw fail('Bekleyen bir ödeme yok.', 'CONFLICT');
  try { await paymentProvider(subscription.provider).retryPayment(subscription.providerRefs.failedOrder); }
  catch (error) { if (error.extensions?.code === 'PROVIDER_REFUSED') throw fail('Ödeme yine alınamadı. Kartını yenilemek için aboneliği yeniden başlat.', 'PAYMENT_FAILED'); throw error; }
  return view(await reconcile(subscription, { now }));
}
/** A frozen account cannot use its package, so it is not renewed either. */
export const cancelRenewalsOf = (userId, { now = new Date() } = {}) => cancel({ userId }, now);
/** For a deleted account: no more charges, no link to the person, the payment record itself stays. TODO(MUHASEBE): how long. */
export async function closeSubscriptionsOf(userId, { now = new Date() } = {}) {
  await cancel({ userId }, now);
  await Promise.all([
    Subscription.updateMany({ userId }, { $set: { userId: null, open: false, status: 'EXPIRED', invoice: { type: 'INDIVIDUAL', name: '', address: '', taxId: '' } } }),
    SubscriptionCheckout.deleteMany({ userId, state: { $in: ['FAILED', 'COMPLETED'] } }),
    SubscriptionCheckout.updateMany({ userId }, { $unset: { invoice: 1 } }),
    StudentVerification.deleteMany({ userId }),
  ]);
}

// ── Notifications and jobs ───────────────────────────────────────────────────

/** A signed notification: remembers it once, then asks the provider. Throws when the provider cannot be asked, so that it is sent again. */
export async function handleWebhook(body, signature, { now = new Date() } = {}) {
  await ready();
  const event = paymentProvider().verifyWebhook(body, signature), eventId = `webhook:${event.eventId}`;
  const subscription = await Subscription.findOne({ 'providerRefs.subscription': event.subscription });
  const stored = await SubscriptionEvent.findOne({ eventId });
  if (stored?.processedAt) return false;
  if (!stored) await record({ eventId, subscriptionId: subscription?._id || null, type: 'NOTIFICATION', processedAt: null });
  // Unknown here means the buyer has not come back yet; the hourly job finishes that checkout.
  if (subscription) await reconcile(subscription, { now });
  await SubscriptionEvent.updateOne({ eventId }, { $set: { processedAt: new Date() } });
  return true;
}

const each = async (items, work) => {
  for (const item of items) try { await work(item); } catch (error) { console.error('SUBSCRIPTION_JOB_ITEM_FAILED', error.extensions?.code || error.name); }
};
/** Finishes what the browser or a notification left open, and learns about renewals nobody told us about. */
export async function reconcileDue({ now = new Date() } = {}) {
  await ready();
  await each(await SubscriptionCheckout.find({ state: 'PENDING', token: { $type: 'string' } }).sort({ createdAt: 1 }).limit(BATCH), checkout => finishCheckout(checkout, { now }));
  await sendProviderCancellations();
  await each(await Subscription.find({ open: true, status: { $in: ['TRIALING', 'ACTIVE', 'PAST_DUE'] }, currentPeriodEnd: { $lte: now } }).sort({ reconciledAt: 1 }).limit(BATCH), item => reconcile(item, { now }));
}
/** Closes what has run out. The rights were gone already: entitlementService compares the dates itself. */
export async function expireDue({ now = new Date() } = {}) {
  await each(await Subscription.find({ open: true, currentPeriodEnd: { $lte: now } }).sort({ currentPeriodEnd: 1 }).limit(BATCH), async item => {
    if (accessEndsAt(item) > now) return;
    const canceled = item.status === 'CANCELED';
    const { modifiedCount } = await Subscription.updateOne({ _id: item._id, open: true, status: item.status, currentPeriodEnd: item.currentPeriodEnd }, { $set: { open: false, status: 'EXPIRED', ...(canceled ? {} : { providerCancelPending: true }) } });
    if (modifiedCount) await record({ eventId: `${item.id}:EXPIRED`, subscriptionId: item._id, type: 'EXPIRED' });
  });
  await sendProviderCancellations();
}

// ── Showing it ───────────────────────────────────────────────────────────────

const view = async subscription => { const student = await studentTerms(subscription); return { id: subscription.id, plan: subscription.plan, period: subscription.period, variant: subscription.priceVariant, priceMinor: subscription.priceMinor,
  status: subscription.status, open: subscription.open, currentPeriodEnd: subscription.currentPeriodEnd, trialEndsAt: subscription.trialEndsAt, creditDays: subscription.creditDays,
  renewsAt: subscription.open && renews(subscription) ? subscription.currentPeriodEnd : null, accessEndsAt: subscription.open ? accessEndsAt(subscription) : null,
  canRetryPayment: subscription.open && subscription.status === 'PAST_DUE' && Boolean(subscription.providerRefs.failedOrder),
  renewalMinor: subscription.open && renews(subscription) ? student.renewalMinor : null, studentUntil: subscription.open ? student.until : null }; };
export async function mySubscriptions(context) {
  const user = await actor(context);
  const items = await Subscription.find({ userId: user._id }).sort({ open: -1, createdAt: -1 }).limit(50);
  const events = await SubscriptionEvent.find({ subscriptionId: { $in: items.map(item => item._id) }, type: { $nin: ['NOTIFICATION', 'PROBLEM'] } }).sort({ createdAt: -1, _id: -1 }).limit(200).lean();
  return Promise.all(items.map(async item => ({ ...await view(item), events: events.filter(event => String(event.subscriptionId) === item.id).map(event => ({ id: String(event._id), type: event.type, amountMinor: event.amountMinor, periodEnd: event.periodEnd, at: event.createdAt })) })));
}

/** What needs an administrator: payments that opened nothing and cancellations the provider has not taken. */
export async function subscriptionIssues(context, { page = 1 } = {}) {
  await requireAdmin(context); pageNumber(page);
  const filter = { state: 'MISMATCH', reviewedAt: null };
  const [checkouts, total, cancellations] = await Promise.all([
    SubscriptionCheckout.find(filter).sort({ createdAt: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE),
    SubscriptionCheckout.countDocuments(filter),
    Subscription.find({ providerCancelPending: true }).sort({ updatedAt: 1 }).limit(PAGE_SIZE),
  ]);
  return { total, page, totalPages: Math.ceil(total / PAGE_SIZE),
    checkouts: checkouts.map(item => ({ id: item.id, plan: item.plan, period: item.period, amountMinor: item.amountMinor, problem: item.problem, providerSubscription: item.providerSubscription, createdAt: item.createdAt })),
    cancellations: cancellations.map(item => ({ id: item.id, plan: item.plan, providerSubscription: item.providerRefs.subscription, error: item.providerCancelError, updatedAt: item.updatedAt })) };
}
export async function closeSubscriptionIssue(context, { id: checkoutId, reason }) {
  id(checkoutId); reason = text(reason, 'Açıklama', 5, 500);
  await AdminAudit.init();
  return transact(async session => {
    const admin = await requireAdmin(context, session);
    const { modifiedCount } = await SubscriptionCheckout.updateOne({ _id: checkoutId, state: 'MISMATCH', reviewedAt: null }, { $set: { reviewedAt: new Date() } }, { session });
    if (!modifiedCount) throw fail('Kayıt daha önce kapatılmış. Listeyi yenileyin.', 'CONFLICT');
    await AdminAudit.create([{ actorId: admin._id, resource: 'SubscriptionCheckout', recordId: checkoutId, action: 'SUBSCRIPTION_ISSUE_CLOSE', reason, fields: ['reviewedAt'] }], { session });
    return true;
  });
}
