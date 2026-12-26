// Names of the packages, for screens that only need to show one. Prices and rights always come from the server.
export const PACKAGE_NAMES = { READER: 'Okur', AUTHOR: 'Yazar', HOST: 'Ev Sahibi', BUNDLE: 'Betik Yerlisi' };
export const packageOptions = Object.entries(PACKAGE_NAMES).map(([value, label]) => ({ value, label }));
export const PERIOD_NAMES = { MONTHLY: 'Aylık', YEARLY: 'Yıllık' };
