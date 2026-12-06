// Kütüphane kartındaki kayıt damgası: "Kasım 2026".
// DateTime ISO metni ya da milisaniye (sayı/metin) gelebilir; okunamayan değer damga çizdirmez.
export function joinedMonth(createdAt) {
  if (createdAt === null || createdAt === undefined || createdAt === '') return '';
  const raw = typeof createdAt === 'string' && /^\d+$/.test(createdAt) ? Number(createdAt) : createdAt;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric' }).format(date);
}
