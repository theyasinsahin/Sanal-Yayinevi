// Editable Turkish editorial copy.
export const storySteps = [
  { id: 'yaz', title: 'Yaz', copy: 'Aklındaki hikâyeye bir yer aç. İlk cümleyi yaz; gerisi kendi yolunu bulur.', line: 'Bir sabah, henüz kimse uyanmamışken, yeni bir hikâye başladı.' },
  { id: 'yayinla', title: 'Yayınla', copy: 'Sayfaların hazırsa okurlarla buluştur. Her yeni okur, hikâyene başka bir pencere açsın.' },
  { id: 'ilgi', title: 'İlgi Topla', copy: 'Kitabını seven okurlar “Basılmasını istiyorum” desin. Para ödemezler; kitabın basılırsa kaç okurun beklediğini gösterirler.' },
  { id: 'basilsin', title: 'Basılsın', copy: 'Okurların ilgisini gören yayınevleri sana teklif gönderebilir. Teklifi değerlendirir, kararını sen verirsin.', actions: [{ label: 'Yazmaya başla', to: '/create-book' }, { label: 'Kitapları keşfet', to: '/feed' }] },
];