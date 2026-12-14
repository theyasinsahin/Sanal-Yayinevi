// Kitap durumunun okura görünen damga metni.
// FUNDING/FUNDED eski (legacy) durumlardır; sunucu bunları yazım açısından tamamlanmış sayar
// (Server/src/services/print/applicationService.js#writingState). Destek kampanyasının gerçek
// durumu ayrıca fundingSummary'den gösterilir, bu damga bir kampanyanın açık olduğunu iddia etmez.
const STAMPS = {
  DRAFT: 'Taslak',
  WRITING: 'Yazılıyor',
  COMPLETED: 'Tamamlandı',
  FUNDING: 'Tamamlandı',
  FUNDED: 'Tamamlandı',
  PUBLISHED: 'Yayımlandı',
};

export const bookStatusStamp = status => STAMPS[status] || null;

// Kart üstündeki "Popüler" damgası (develop'taki eşikle aynı).
export const isPopularBook = book => (book?.stats?.views || 0) > 1000;

// Yaklaşık okuma süresi: sayfa başına ~20 sn (develop: Math.ceil(pageCount / 3) dk).
export const estimatedReadMinutes = pageCount => (pageCount > 0 ? Math.ceil(pageCount / 3) : 0);
