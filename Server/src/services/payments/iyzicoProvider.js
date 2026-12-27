// iyzico's subscription product, sandbox only. Answers are reduced to the shape in index.js; nothing else leaves this file.
import { fail } from '../../utils/serviceGuards.js';
import { iyzicoRequest } from './iyzicoClient.js';
import { iyzicoPlanCodes, PRICE_LIST } from './config.js';
import { readWebhook } from './webhookSignature.js';

// TODO(KVKK): iyzico's customer record asks for an identity number, a phone number and a city. Betik does not collect
// them; in the sandbox these are iyzico's own sample values. What a live account needs is decided before going live.
const SANDBOX_CUSTOMER = { identityNumber: '11111111111', gsmNumber: '+905350000000', city: 'İstanbul', country: 'Turkey' };
const MAX_PAGE_LENGTH = 50000;

const date = value => (Number.isSafeInteger(value) && value > 0 ? new Date(value) : null);
const toMinor = value => { const minor = Math.round(Number(value) * 100); return Number.isSafeInteger(minor) ? minor : null; };
const planOf = reference => PRICE_LIST.find(price => iyzicoPlanCodes()[price.key] === reference)?.key || null;
const accepted = result => {
  if (result.status !== 'success') throw fail('iyzico işlemi kabul etmedi.', 'PROVIDER_REFUSED');
  return result;
};
const orderStatus = order => {
  if (order.orderStatus === 'SUCCESS') return 'PAID';
  return order.paymentAttempts?.some(attempt => attempt.paymentStatus === 'FAILED') || !['WAITING', undefined].includes(order.orderStatus) ? 'FAILED' : 'WAITING';
};
/** iyzico's subscription record in our words. */
export const readSubscription = data => ({
  ref: data.referenceCode, customer: data.customerReferenceCode || null, priceKey: planOf(data.pricingPlanReferenceCode),
  status: data.subscriptionStatus, startedAt: date(data.startDate) || date(data.createdDate), trialEndsAt: data.trialDays > 0 ? date(data.trialEndDate) : null,
  orders: (data.orders || []).map(order => ({ ref: order.referenceCode, status: orderStatus(order), currency: order.currencyCode, amountMinor: toMinor(order.price), startAt: date(order.startPeriod), endAt: date(order.endPeriod) })),
});

export const iyzicoProvider = {
  name: 'IYZICO_SANDBOX',
  // The payment page may run iyzico's own script and frames only.
  pageSources: { script: 'https://*.iyzipay.com', style: "'unsafe-inline' https://*.iyzipay.com", other: 'https://*.iyzipay.com' },

  async startCheckout({ checkoutId, priceKey, callbackUrl, buyer }) {
    const pricingPlanReferenceCode = iyzicoPlanCodes()[priceKey];
    if (!pricingPlanReferenceCode) throw fail('Bu paketin ödeme planı hazır değil.', 'PAYMENTS_DISABLED');
    const words = buyer.name.trim().split(/\s+/), name = words.shift(), surname = words.join(' ') || name;
    const address = { contactName: buyer.name, address: buyer.address, city: SANDBOX_CUSTOMER.city, country: SANDBOX_CUSTOMER.country };
    const result = accepted(await iyzicoRequest('subscriptionCheckoutForm', 'initialize', {
      locale: 'tr', conversationId: checkoutId, callbackUrl, pricingPlanReferenceCode, subscriptionInitialStatus: 'ACTIVE',
      customer: { name, surname, email: buyer.email, identityNumber: SANDBOX_CUSTOMER.identityNumber, gsmNumber: SANDBOX_CUSTOMER.gsmNumber, billingAddress: address, shippingAddress: address },
    }));
    if (typeof result.token !== 'string' || !result.token || typeof result.checkoutFormContent !== 'string' || result.checkoutFormContent.length > MAX_PAGE_LENGTH) throw fail('iyzico ödeme sayfası hazırlanamadı.', 'PROVIDER_UNAVAILABLE');
    return { token: result.token, pageContent: `<div id="iyzipay-checkout-form" class="responsive"></div>${result.checkoutFormContent}` };
  },

  async retrieveCheckout(token) {
    const result = await iyzicoRequest('subscriptionCheckoutForm', 'retrieve', { checkoutFormToken: token });
    if (result.status === 'success' && result.data?.referenceCode) return { state: 'SUCCESS', subscription: result.data.referenceCode };
    // An unfinished form and a refused card look alike here; the page is valid for half an hour, so later it is final.
    return { state: 'UNFINISHED', subscription: null };
  },

  async retrieveSubscription(ref) {
    const { data } = accepted(await iyzicoRequest('subscription', 'retrieve', { subscriptionReferenceCode: ref }));
    const record = data?.items ? data.items.find(item => item.referenceCode === ref) : data;
    if (record?.referenceCode !== ref) throw fail('iyzico abonelik kaydını döndürmedi.', 'PROVIDER_UNAVAILABLE');
    return readSubscription(record);
  },

  async changePrice(ref, priceKey) {
    const plan = iyzicoPlanCodes()[priceKey];
    if (!plan) throw fail('Bu paketin ödeme planı hazır değil.', 'PAYMENTS_DISABLED');
    const result = await iyzicoRequest('subscription', 'upgrade', { locale: 'tr', subscriptionReferenceCode: ref, newPricingPlanReferenceCode: plan, upgradePeriod: 'NEXT_PERIOD', useTrial: false });
    if (result.status === 'success' && result.data?.referenceCode) return result.data.referenceCode;
    // Refused, perhaps because an earlier request went through and only its answer was lost.
    const { data } = accepted(await iyzicoRequest('subscription', 'search', { locale: 'tr', page: 1, count: 10, parentReferenceCode: ref }));
    const successor = data?.items?.find(item => item.parentReferenceCode === ref && item.pricingPlanReferenceCode === plan);
    if (!successor) throw fail('iyzico fiyat değişikliğini kabul etmedi.', 'PROVIDER_REFUSED');
    return successor.referenceCode;
  },
  async cancel(ref) { accepted(await iyzicoRequest('subscription', 'cancel', { subscriptionReferenceCode: ref })); },
  async retryPayment(order) { accepted(await iyzicoRequest('subscriptionPayment', 'retry', { locale: 'tr', referenceCode: order })); },
  verifyWebhook: (body, signature) => readWebhook(body, signature, { secretKey: process.env.IYZICO_SECRET_KEY, merchantId: process.env.IYZICO_MERCHANT_ID }),
};
