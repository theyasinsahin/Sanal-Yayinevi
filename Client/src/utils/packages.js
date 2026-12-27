// Names of the packages, for screens that only need to show one. Prices and rights always come from the server.
export const PACKAGE_NAMES = { READER: 'Okur', AUTHOR: 'Yazar', HOST: 'Ev Sahibi', BUNDLE: 'Betik Yerlisi' };
export const packageOptions = Object.entries(PACKAGE_NAMES).map(([value, label]) => ({ value, label }));
export const PERIOD_NAMES = { MONTHLY: 'Aylık', YEARLY: 'Yıllık' };

/** What each right means to a reader of the package page. The list itself comes from the server. */
export const ENTITLEMENT_LABELS = {
  READER_UNDERLINE: 'Satırların altını çizip arkadaşlarınla paylaşma',
  READER_QUOTE_NOTEBOOK: 'Notlu alıntı defteri',
  READER_WEEKLY_REPORT: 'Haftalık okuma karnesi',
  READER_AI_RECOMMENDATIONS: 'Okuma geçmişine göre kişisel öneriler (18 yaş ve üstü)',
  READER_GOALS: 'Okuma hedefleri ve kişisel meydan okumalar',
  READER_OFFLINE: 'Mobil uygulamada çevrimdışı okuma',
  READER_THEMES: 'Okuma temaları ve yazı tipleri',
  AUTHOR_NAMED_READERS: 'Adını göstermeye izin veren okurların listesi',
  AUTHOR_CHAPTER_ANALYTICS: 'Bölüm bölüm okur analizi',
  AUTHOR_MANUSCRIPT_REVIEW: 'El yazması ön değerlendirmesi',
  AUTHOR_PRINT_EXPORT: 'Baskıya hazır PDF ve EPUB',
  AUTHOR_BETA_ROOM: 'Beta okurların için özel bir oda',
  AUTHOR_SCHEDULED_CHAPTERS: 'İleri tarihli bölüm yayını',
  AUTHOR_PUBLISHER_REQUESTS: 'Anlaşmalı yayınevlerinden teklif isteme',
  HOST_MULTI_ROOMS: 'Bir ay beklemeden, dilediğin kadar oda açma',
  HOST_PRIVATE_ROOMS: 'Takipçilere özel ve davetli odalar',
  HOST_SCHEDULE: 'Oturum takvimi ve hatırlatmalar',
  HOST_COHOST: 'Ortak ev sahibi',
  HOST_ROOM_STATS: 'Oda istatistikleri',
  HOST_ARCHIVE: 'Oturum notu ve arşiv',
  HOST_ROOM_PAGE: 'Odana özel sayfa',
  BUNDLE_BADGE: '“Yerli” rozeti',
  EARLY_ACCESS: 'Yeni özelliklere erken erişim',
  ROADMAP_VOTE: 'Yol haritasında oy hakkı',
};

/** The packages that hold a right, for screens that know it is missing before the server has refused anything. */
export const plansFor = entitlement => ['READER', 'AUTHOR', 'HOST'].filter(plan => entitlement?.startsWith(`${plan}_`)).concat('BUNDLE');

/** The rights and packages behind a refused action, or null for every other error. */
export function lockedBy(error) {
  const extensions = error?.graphQLErrors?.find(item => item.extensions?.code === 'ENTITLEMENT_REQUIRED')?.extensions;
  return extensions ? { entitlement: extensions.entitlement, plans: extensions.plans || [] } : null;
}
export const errorCode = error => error?.graphQLErrors?.[0]?.extensions?.code;
