// Early access: Betik Yerlisi members use a finished feature before its flag opens it for everybody.
// 1. The feature's service asks bundleService.requireFeature instead of featureEnabled, and gets a line here.
// 2. EARLY_ACCESS_FEATURES=yearInReview,… opens it early (config/environment.js). Nothing is early by default.
// A feature without a line here is never opened early, even when the variable names it.
export const EARLY_ACCESS = Object.freeze({
  yearInReview: { name: 'Yılın özeti', description: 'Okuma yılının özeti ve paylaşılabilir kartları, herkese açılmadan önce.' },
});
