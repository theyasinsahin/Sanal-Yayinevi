// Packages, prices (kuruş, VAT included), rights and the trial, all in one place.
// A price cannot be changed at iyzico once it is created: a new price needs a new plan code (scripts/syncIyzicoPlans.js).
export const TRIAL_DAYS = 7;
/** How long the rights stay open after a renewal that could not be charged, or has not been heard of yet. */
export const PAYMENT_GRACE_DAYS = 3;

const READER = ['READER_UNDERLINE', 'READER_QUOTE_NOTEBOOK', 'READER_WEEKLY_REPORT', 'READER_AI_RECOMMENDATIONS', 'READER_GOALS', 'READER_OFFLINE', 'READER_THEMES'];
const AUTHOR = ['AUTHOR_NAMED_READERS', 'AUTHOR_CHAPTER_ANALYTICS', 'AUTHOR_MANUSCRIPT_REVIEW', 'AUTHOR_PRINT_EXPORT', 'AUTHOR_BETA_ROOM', 'AUTHOR_SCHEDULED_CHAPTERS', 'AUTHOR_PUBLISHER_REQUESTS'];
const HOST = ['HOST_MULTI_ROOMS', 'HOST_PRIVATE_ROOMS', 'HOST_SCHEDULE', 'HOST_COHOST', 'HOST_ROOM_STATS', 'HOST_ARCHIVE', 'HOST_ROOM_PAGE'];

const plan = value => Object.freeze({ ...value, prices: Object.freeze(value.prices), entitlements: Object.freeze(value.entitlements) });
/** BUNDLE holds the rights of the other three and its own. */
export const PLANS = Object.freeze({
  READER: plan({ name: 'Okur', prices: { MONTHLY: 4900, YEARLY: 44900, STUDENT_MONTHLY: 2900 }, entitlements: READER, onSale: true }),
  AUTHOR: plan({ name: 'Yazar', prices: { MONTHLY: 11900, YEARLY: 109900 }, entitlements: AUTHOR, onSale: true }),
  HOST: plan({ name: 'Ev Sahibi', prices: { MONTHLY: 9900, YEARLY: 89900 }, entitlements: HOST, onSale: true }),
  BUNDLE: plan({ name: 'Betik Yerlisi', prices: { MONTHLY: 17900, YEARLY: 164900 }, entitlements: [...READER, ...AUTHOR, ...HOST, 'BUNDLE_BADGE', 'EARLY_ACCESS', 'ROADMAP_VOTE'], onSale: true }),
});
export const PLAN_CODES = Object.freeze(Object.keys(PLANS));
export const PERIODS = Object.freeze(['MONTHLY', 'YEARLY']);
export const PRICE_VARIANTS = Object.freeze(['STANDARD', 'STUDENT']);
export const ENTITLEMENTS = PLANS.BUNDLE.entitlements;
export const plansWith = entitlement => PLAN_CODES.filter(code => PLANS[code].entitlements.includes(entitlement));
/** The price in kuruş, or null when this package is not offered that way (students: monthly Reader only). */
export const priceOf = (code, period, variant = 'STANDARD') => PLANS[code]?.prices[variant === 'STUDENT' ? `STUDENT_${period}` : period] ?? null;

/** What is free today stays free for everybody while subscriptions are switched off. Reader insights never were live, so they start as a paid right.
 *  More than one room a month is not on the list: that limit holds from the first day. */
export const FREE_UNTIL_SALE = Object.freeze(['READER_UNDERLINE', 'AUTHOR_NAMED_READERS', 'AUTHOR_MANUSCRIPT_REVIEW', 'HOST_PRIVATE_ROOMS']);
