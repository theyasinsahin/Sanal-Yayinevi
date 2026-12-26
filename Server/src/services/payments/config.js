// Read at call time, so every caller shares the same explicit off switch.
// Only the iyzico sandbox is accepted; a live iyzico API origin is never enabled here.
import { featureEnabled } from '../../config/environment.js';
import { PERIODS, PLAN_CODES, PLANS, PRICE_VARIANTS, priceOf, TRIAL_DAYS } from '../../config/plans.js';

export const IYZICO_SANDBOX_URL = 'https://sandbox-api.iyzipay.com';

export function iyzicoSandboxConfigured(env = process.env) {
  try {
    return new URL(env.IYZICO_BASE_URL).href === `${IYZICO_SANDBOX_URL}/` && !!env.IYZICO_API_KEY && !!env.IYZICO_SECRET_KEY;
  } catch { return false; }
}

/** The trial belongs to the payment plan at iyzico, so every price exists there twice. */
export const priceKey = ({ plan, period, variant = 'STANDARD', trial }) => [plan, period, variant, ...(trial ? ['TRIAL'] : [])].join('_');
export const PRICE_LIST = Object.freeze(PLAN_CODES.flatMap(plan => PRICE_VARIANTS.flatMap(variant => PERIODS.flatMap(period => {
  const amountMinor = priceOf(plan, period, variant);
  return amountMinor === null ? [] : [false, true].map(trial => Object.freeze({ key: priceKey({ plan, period, variant, trial }), plan, period, variant, trial, trialDays: trial ? TRIAL_DAYS : 0, amountMinor }));
}))));

/** Payment plan codes created by scripts/syncIyzicoPlans.js: {"READER_MONTHLY_STANDARD":"<code>", …} */
export function iyzicoPlanCodes(env = process.env) {
  let codes;
  try { codes = JSON.parse(env.IYZICO_PLAN_CODES || '{}'); } catch { return {}; }
  return codes && typeof codes === 'object' && !Array.isArray(codes) ? codes : {};
}

/** Tests can never reach a real provider, whatever the environment says. */
export function subscriptionProviderName(env = process.env) {
  return env.NODE_ENV === 'test' || (env.SUBSCRIPTION_PROVIDER === 'fake' && env.NODE_ENV !== 'production') ? 'FAKE' : 'IYZICO_SANDBOX';
}

/** Checked at startup, and only when subscriptions are switched on. */
export function subscriptionConfigProblems(env = process.env) {
  if (!featureEnabled('subscriptions', env)) return [];
  // Test cards must never open real packages.
  if (env.NODE_ENV === 'production') return ['SUBSCRIPTIONS_ENABLED üretimde açılamaz: yalnız iyzico test ortamı destekleniyor, test kartıyla gerçek paket açılırdı.'];
  if (subscriptionProviderName(env) === 'FAKE') return [];
  const problems = [];
  if (!iyzicoSandboxConfigured(env)) problems.push('Abonelik için iyzico test ayarları eksik (IYZICO_BASE_URL, IYZICO_API_KEY, IYZICO_SECRET_KEY). Yerelde denemek için SUBSCRIPTION_PROVIDER=fake kullanın.');
  const codes = iyzicoPlanCodes(env), missing = PRICE_LIST.filter(price => PLANS[price.plan].onSale && !codes[price.key]).map(price => price.key);
  if (missing.length) problems.push(`IYZICO_PLAN_CODES içinde eksik ödeme planı: ${missing.join(', ')}. npm run iyzico:plans komutunu çalıştırın.`);
  return problems;
}
