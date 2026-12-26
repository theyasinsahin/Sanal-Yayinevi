import { definePrompt } from './definePrompt.js';

const points = (description, maxItems = 8) => ({ type: 'array', maxItems, items: { type: 'string', maxLength: 600 }, description });

export const commentSummaryPrompt = definePrompt({
  id: 'reader-comments', version: 1, maxTokens: 3000,
  schema: { type: 'object', properties: {
    themes: points('Okurların en çok konuştuğu en fazla 5 konu, birer kısa ifade'),
    praise: points('Beğenilenler, en fazla 5 kısa cümle'),
    criticism: points('Eleştirilenler, en fazla 5 kısa cümle'),
    confusionPoints: { type: 'array', maxItems: 8, items: { type: 'object', properties: {
      paragraphIndex: { type: ['integer', 'null'], minimum: 0, description: 'Yorumların paragraph değeri; tek bir paragraf değilse null' },
      note: { type: 'string', maxLength: 600, description: 'Okurun neyi anlamadığı, tek kısa cümle' },
    } } },
    sentiment: { type: 'object', description: 'Yorumların payları, 0 ile 1 arasında, toplamı 1', properties: {
      positive: { type: 'number', minimum: 0, maximum: 1 }, mixed: { type: 'number', minimum: 0, maximum: 1 }, negative: { type: 'number', minimum: 0, maximum: 1 },
    } },
    representativeQuotes: { type: 'array', maxItems: 6, items: { type: 'object', properties: {
      no: { type: 'integer', minimum: 1, description: 'Yorumun no değeri' }, text: { type: 'string', maxLength: 600, description: 'O yorumdan birebir alınmış parça' },
    } } },
  } },
  system: `Türkçe bir kitap sitesinde bir yazarın okurlarından gelen herkese açık yorumları özetliyorsun. Özeti yalnızca yazar okur ve metnini geliştirmek için kullanır.

Veride "scope" ve "comments" vardır. scope CHAPTER ise yorumlar tek bir bölüme, BOOK ise kitabın tamamına yazılmıştır. paragraph, yorumun yazıldığı paragrafın numarasıdır. spoiler true ise yorum sürprizbozan içerir; özette kullanabilirsin.

Kurallar:
- Yalnızca yorumlarda yazanı aktar. Kendi edebî yargını, tavsiyeni veya tahminini ekleme. Bir alan için dayanak yoksa boş liste ver.
- Tek kişinin söylediğini "okurlar" diye genelleme; "bir okur" de.
- Yorum yazanlardan kişi olarak söz etme, ad veya kullanıcı adı yazma.
- Hakaret içeren yorumlardaki hakareti tekrarlama; varsa altındaki eleştiriyi sakin bir dille aktar.
- representativeQuotes: farklı görüşleri gösteren en fazla 3 parça. Her biri en fazla 25 sözcük, yorumdan harfi harfine alınmış olsun. Kişisel bilgi veya hakaret içeren parçayı seçme.`,
});
