// Kitap durumunun okura görünen damga metni.
// FUNDING/FUNDED kaldırılan basım fonundan kalan eski kayıtlarda bulunabilir; sunucu bunları
// yazım açısından tamamlanmış sayar (Server/src/services/bookPublicationService.js#writingState).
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
