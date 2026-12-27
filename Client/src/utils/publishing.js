// Names shown for the codes of publisher requests and offers.
export const DEAL_NAMES = { TRADITIONAL: 'Yayınevi masrafı üstlenir', CO_PUBLISHING: 'Ortak yayın', AUTHOR_FUNDED: 'Yazar masrafa katılır' };
export const REQUEST_NAMES = { SENT: 'Gönderildi', VIEWED: 'Görüldü', REPLIED: 'Yanıtlandı', DECLINED: 'Reddedildi', CONTACT_SHARED: 'İletişim paylaşıldı', CLOSED: 'Kapandı' };
export const OFFER_NAMES = { SENT: 'Gönderildi', VIEWED: 'Görüldü', ACCEPTED_FOR_TALKS: 'Görüşme kabul edildi', DECLINED: 'Reddedildi', EXPIRED: 'Süresi doldu', WITHDRAWN: 'Geri çekildi' };
export const FEE_NAMES = { PENDING_INVOICE: 'Fatura bekliyor', INVOICED: 'Faturalandı', PAID: 'Ödendi', WAIVED: 'Alınmıyor' };
export const options = (names, empty) => [...(empty ? [{ value: '', label: empty }] : []), ...Object.entries(names).map(([value, label]) => ({ value, label }))];

export const day = value => value ? new Date(value).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) : '—';
export const percent = value => `%${Number(value).toLocaleString('tr-TR', { maximumFractionDigits: 1 })}`;
export const NOT_BINDING = 'tahmini, bağlayıcı değil';

/** "13,5 × 21 cm, 240 sayfa, …" from codes and the list of choices the server gave. */
export function specsText(specs, choices) {
  if (!specs) return '';
  const label = (list, code) => choices?.[list]?.find(item => item.code === code)?.label || code;
  return `${label('sizes', specs.size)}, ${specs.pages} sayfa, ${label('papers', specs.paper)}, ${label('covers', specs.cover).toLocaleLowerCase('tr')}, iç baskı ${label('innerColors', specs.innerColor).toLocaleLowerCase('tr')}, ${specs.quantity.toLocaleString('tr-TR')} adet`;
}
