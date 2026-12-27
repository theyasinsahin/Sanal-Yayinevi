// Print choices, limits of a publisher record and the allowed steps of a request, in one place.
const choices = values => Object.freeze(Object.fromEntries(Object.entries(values).map(([code, value]) => [code, Object.freeze(typeof value === 'string' ? { label: value } : value)])));

/** wordsPerPage only feeds the suggested page count (11 pt body text); the author can change it. */
export const TRIM_SIZES = choices({
  CM_12X19_5: { label: '12 × 19,5 cm', wordsPerPage: 220 },
  CM_13_5X19_5: { label: '13,5 × 19,5 cm', wordsPerPage: 245 },
  CM_13_5X21: { label: '13,5 × 21 cm', wordsPerPage: 270 },
  CM_14X21: { label: '14 × 21 cm', wordsPerPage: 285 },
  CM_16X24: { label: '16 × 24 cm', wordsPerPage: 370 },
});
export const PAPERS = choices({ HAMUR_1: '1. hamur', HAMUR_3: '3. hamur', ENZO: 'Enzo', SAMUA: 'Şamua', KUSE: 'Kuşe' });
export const COVERS = choices({ KARTON: 'Karton kapak', SIVAMA: 'Sıvama (sert) kapak' });
export const INNER_COLORS = choices({ BLACK: 'Siyah beyaz', COLOR: 'Renkli' });
export const DEAL_TYPES = choices({ TRADITIONAL: 'Yayınevi masrafı üstlenir', CO_PUBLISHING: 'Ortak yayın', AUTHOR_FUNDED: 'Yazar masrafa katılır' });

export const PUBLISHER_LIMITS = Object.freeze({ threshold: [100, 300], defaultThreshold: 200, responseDays: [1, 90], defaultResponseDays: 14, members: 20, templates: 10, rows: 200, tiers: 12, pages: [16, 2000], quantity: [50, 100000], priceTableDays: 366 });
export const SAMPLE_CHAPTERS = 3;
/** Below this many readers a rate could point at one person. */
export const MIN_READERS_FOR_RATE = 5;
export const OFFER_RETENTION_MONTHS = 24;

/** Allowed steps of an author's request: next status → where it may come from. */
export const REQUEST_STEPS = Object.freeze({
  VIEWED: ['SENT'], REPLIED: ['SENT', 'VIEWED'], DECLINED: ['SENT', 'VIEWED', 'REPLIED'],
  CONTACT_SHARED: ['REPLIED'], CLOSED: ['SENT', 'VIEWED', 'REPLIED', 'CONTACT_SHARED'],
});
export const REQUEST_STATUSES = Object.freeze(['SENT', ...Object.keys(REQUEST_STEPS)]);
/** Steps after which nothing more can happen. */
export const FINAL_STATUSES = Object.freeze(['DECLINED', 'CLOSED']);

export const suggestedPages = (words, size) => {
  const [least, most] = PUBLISHER_LIMITS.pages, pages = Math.ceil(words / TRIM_SIZES[size].wordsPerPage);
  return Math.min(most, Math.max(least, pages + pages % 2));
};

/** Allowed steps of a publisher's offer. A talk that was opened can later be ended without changing the status. */
export const OFFER_STEPS = Object.freeze({
  VIEWED: ['SENT'], ACCEPTED_FOR_TALKS: ['SENT', 'VIEWED'], DECLINED: ['SENT', 'VIEWED'], EXPIRED: ['SENT', 'VIEWED'], WITHDRAWN: ['SENT', 'VIEWED'],
});
export const OFFER_STATUSES = Object.freeze(['SENT', ...Object.keys(OFFER_STEPS)]);
export const OFFER_LIMITS = Object.freeze({ validDays: [3, 90], printRun: [50, 100000], rightsYears: [1, 20], perDay: 20 });
export const FEE_STEPS = Object.freeze({ INVOICED: ['PENDING_INVOICE'], PAID: ['INVOICED'], WAIVED: ['PENDING_INVOICE', 'INVOICED'], PENDING_INVOICE: ['WAIVED'] });
export const FEE_STATUSES = Object.freeze(['PENDING_INVOICE', 'INVOICED', 'PAID', 'WAIVED']);
