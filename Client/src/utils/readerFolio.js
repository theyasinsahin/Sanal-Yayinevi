// Okuma sayfasının altındaki folio: bölümün basılı sayfa aralığı.
// Aralık, önceki bölümlerin pageCount toplamından hesaplanır. Bu bölüm ya da öncekilerden
// biri sayfa sayısı taşımıyorsa (gizli, kilitli ya da henüz hesaplanmamış) sıra numarası gösterilir.
export function chapterFolio(chapters, index) {
  const list = Array.isArray(chapters) ? chapters : [];
  if (!list[index]) return '';
  const counts = list.slice(0, index + 1).map(chapter => chapter?.pageCount);
  if (!counts.every(count => Number.isInteger(count) && count > 0)) return `Bölüm ${index + 1} / ${list.length}`;
  const start = counts.slice(0, -1).reduce((sum, count) => sum + count, 0) + 1;
  const end = start + counts[counts.length - 1] - 1;
  return start === end ? `s. ${start}` : `s. ${start}–${end}`;
}

// Sayfa başlığı (running head): "Kitap · Bölüm".
export const runningHead = (bookTitle, chapterTitle) => [bookTitle, chapterTitle].filter(Boolean).join(' · ');
