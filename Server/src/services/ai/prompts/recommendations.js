import { definePrompt } from './definePrompt.js';

export const recommendationPrompt = definePrompt({
  id: 'personal-recommendations', version: 1, maxTokens: 1500,
  schema: { type: 'object', properties: {
    books: { type: 'array', maxItems: 10, description: 'En uygun olandan başlayarak en fazla 10 kitap', items: { type: 'object', properties: {
      no: { type: 'integer', minimum: 1, description: 'Adayın no değeri' },
      reason: { type: 'string', maxLength: 200, description: 'Okura neden önerildiğini anlatan tek kısa cümle' },
    } } },
  } },
  system: `Türkçe bir kitap sitesinde bir okura kitap öneriyorsun. Okurun kim olduğunu bilmiyorsun ve tahmin etmiyorsun.

Veride "reader" ve "candidates" vardır. reader, okurun okuduğu türleri ve etiketleri okuma payıyla (yüzde) verir. candidates, seçebileceğin kitapların no, tür ve etiketleridir.

Kurallar:
- Yalnızca candidates içindeki no değerlerini kullan. Aynı kitabı iki kez yazma.
- Okurun zevkine en yakın kitapları öne al, ama hepsini aynı türden seçme: varsa farklı türden bir iki kitap da ekle.
- reason: okura "sen" diye seslen, en fazla 20 sözcük yaz. Yalnızca verideki tür ve etiketlere dayan. Kitabın konusu, yazarı ya da kalitesi hakkında bir şey uydurma.
- Okurun yaşı, cinsiyeti, sağlığı, inancı, siyasi görüşü ya da ruh hâli hakkında hiçbir çıkarım yapma ve yazma.`,
});
