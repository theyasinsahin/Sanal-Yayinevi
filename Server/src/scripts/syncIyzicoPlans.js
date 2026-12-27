// Creates the products and payment plans of src/config/plans.js in the iyzico SANDBOX and prints the
// IYZICO_PLAN_CODES line for .env. A payment plan's price cannot be changed at iyzico, so the amount is
// part of its name: a new price becomes a new plan and running subscriptions keep the old one.
// Running it again creates only what is missing.
//
// Dry run (default, creates nothing):  npm run iyzico:plans
// Create:                              npm run iyzico:plans -- --apply
import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { PLAN_CODES, PLANS } from '../config/plans.js';
import { PRICE_LIST } from '../services/payments/config.js';
import { iyzicoRequest } from '../services/payments/iyzicoClient.js';

const LIST = { page: 1, count: 100 };
export const planName = price => `${price.key} ${price.amountMinor}`;
const productName = plan => `Betik ${PLANS[plan].name}`;

async function ask(resource, method, input) {
  const result = await iyzicoRequest(resource, method, { locale: 'tr', ...input });
  // Shown on purpose: this is a command line tool, and the usual reason is that the add-on is off.
  if (result.status !== 'success') throw new Error(`iyzico ${resource}.${method} isteğini reddetti: ${result.errorCode || ''} ${result.errorMessage || ''}`.trim());
  return result.data;
}

export async function syncIyzicoPlans({ apply = false } = {}) {
  const report = { mode: apply ? 'apply' : 'dry-run', created: [], missing: [], codes: {} };
  const products = (await ask('subscriptionProduct', 'retrieveList', LIST))?.items || [];
  for (const plan of PLAN_CODES) {
    let product = products.find(item => item.name === productName(plan));
    if (!product) {
      report[apply ? 'created' : 'missing'].push(productName(plan));
      if (apply) product = await ask('subscriptionProduct', 'create', { name: productName(plan), description: `Betik ${PLANS[plan].name} paketi` });
    }
    const existing = product ? (await ask('subscriptionPricingPlan', 'retrieveList', { productReferenceCode: product.referenceCode, ...LIST }))?.items || [] : [];
    for (const price of PRICE_LIST.filter(item => item.plan === plan)) {
      let found = existing.find(item => item.name === planName(price));
      if (!found) {
        report[apply ? 'created' : 'missing'].push(planName(price));
        if (!apply) continue;
        found = await ask('subscriptionPricingPlan', 'create', { productReferenceCode: product.referenceCode, name: planName(price), price: (price.amountMinor / 100).toFixed(2), currencyCode: 'TRY',
          paymentInterval: price.period, paymentIntervalCount: 1, trialPeriodDays: price.trialDays, planPaymentType: 'RECURRING' });
      }
      report.codes[price.key] = found.referenceCode;
    }
  }
  return report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  try {
    if (args.some(arg => arg !== '--apply')) throw new Error('Yalnız --apply seçeneği kullanılabilir.');
    const { codes, ...report } = await syncIyzicoPlans({ apply: args.includes('--apply') });
    console.log(JSON.stringify(report, null, 2));
    console.log(`IYZICO_PLAN_CODES=${JSON.stringify(codes)}`);
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
