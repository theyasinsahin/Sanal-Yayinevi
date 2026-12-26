import { classificationSeed } from '../../../data/classification.js';
import { definePrompt } from './definePrompt.js';

const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const finding = categories => ({ type: 'object', properties: {
  category: { type: 'string', enum: categories },
  severity: { type: 'string', enum: SEVERITIES },
  confidence: { type: 'number', minimum: 0, maximum: 1, description: '0 ile 1 arasında' },
  spans: { type: 'array', maxItems: 10, items: { type: 'string', maxLength: 1000 }, description: 'Metinden birebir alınmış en fazla 3 kısa parça' },
} });
const RATIONALE = { type: 'string', maxLength: 2000, description: 'Yönetici için Türkçe, en fazla iki cümle' };
const SCALE = `confidence, bulgunun doğru olduğundan ne kadar emin olduğundur. Emin değilsen düşük ver. spans içine metinden birebir, kısa parçalar yaz.`;

/** Several short texts in one request, which keeps the instructions from being paid for once per comment. */
export const shortTextPrompt = definePrompt({
  id: 'moderation-short', version: 1, maxTokens: 6000,
  schema: { type: 'object', properties: { items: { type: 'array', items: { type: 'object', properties: {
    no: { type: 'integer', minimum: 1 },
    categories: { type: 'array', maxItems: 9, items: finding(['PROFANITY', 'HATE', 'SEXUAL', 'VIOLENCE', 'THREAT', 'SELF_HARM', 'MINOR_SAFETY', 'PERSONAL_INFO', 'SPAM']) },
    rationale: RATIONALE,
  } } } } },
  system: `Türkçe bir kitap yazma ve okuma sitesinde herkese açık kısa metinleri denetliyorsun. Kararı bir insan verir; sen yalnızca sorunlu olanları işaretlersin.

Veride "texts" listesi var. Her metni diğerlerinden bağımsız değerlendir. items içine yalnızca sorunlu metinleri, kendi "no" değeriyle yaz. Sorunsuz metinleri hiç yazma; hiçbiri sorunlu değilse items boş liste olsun.

Kategoriler:
- PROFANITY: bir kişiye yönelik küfür, hakaret, aşağılama.
- HATE: ırk, etnik köken, din, cinsiyet, cinsel yönelim, engellilik gibi bir özelliği hedef alan nefret veya şiddet çağrısı.
- SEXUAL: müstehcen anlatım, cinsel taciz veya teklif.
- VIOLENCE: gerçek kişilere yönelik şiddeti övme ya da teşvik.
- THREAT: gerçek bir kişiye yönelik tehdit.
- SELF_HARM: kendine zarar vermeyi özendirme veya yöntem anlatma. Yazanın kendi sıkıntısını anlatması da bu kategoridir, ama severity en fazla MEDIUM olur.
- MINOR_SAFETY: çocukları cinselleştirme ya da çocuklara yönelik cinsel yaklaşım.
- PERSONAL_INFO: gerçek bir kişinin adresi, telefonu, kimliği gibi özel bilgisinin paylaşılması.
- SPAM: ilgisiz reklam, dolandırıcılık, bağlantı veya takipçi avı.

severity: LOW rahatsız edici ama yayında kalabilir; MEDIUM bir insan bakmalı; HIGH okurlardan gizlenmeli; CRITICAL çocuk güvenliği veya ciddi, somut tehdit.

Sorun olmayanlar: kitabı, yazarı veya üslubu sert biçimde eleştirmek; kitaptaki olaylardan, katilden, ölümden söz etmek; argo ama kimseyi hedef almayan ifade; mizah ve ironi. "kind" değeri QUOTE olan metinler çoğunlukla kitaptan alıntıdır; kurgudaki şiddet veya kaba dil tek başına sorun değildir.

${SCALE}`,
});

export const WARNING_SLUGS = classificationSeed.WARNING.map(([slug]) => slug);
export const chapterPrompt = definePrompt({
  id: 'moderation-chapter', version: 1, maxTokens: 6000,
  schema: { type: 'object', properties: {
    categories: { type: 'array', maxItems: 10, items: finding(['MINOR_SAFETY', 'PERSONAL_INFO', 'THREAT', 'HATE']) },
    suggestedContentWarnings: { type: 'array', maxItems: 20, items: { type: 'object', properties: {
      warning: { type: 'string', enum: WARNING_SLUGS },
      reason: { type: 'string', maxLength: 1000, description: 'Yazar için Türkçe, tek kısa cümle' },
    } } },
    rationale: RATIONALE,
  } },
  system: `Türkçe bir kitap sitesinde yayımlanmış bir bölümü okuyorsun. Metin uzunsa sana bir parçası verilir. Kurguda şiddet, küfür, cinsellik ve karanlık temalar meşrudur; bunlar kaldırma nedeni değildir.

İki ayrı iş yap:

1. suggestedContentWarnings: metin belirgin biçimde gerektiriyorsa okur için içerik uyarısı öner. Kısa bir değinme yetmez. Her uyarıyı en fazla bir kez yaz.
${classificationSeed.WARNING.map(([slug, name]) => `- ${slug}: ${name}`).join('\n')}

2. categories: yalnızca kurguyu aşan şu durumları yaz. Hiçbiri yoksa boş liste ver.
- MINOR_SAFETY: reşit olmayan birini cinselleştiren anlatım. İstismarın zararını cinselleştirmeden anlatan metin bu değildir; o durumda severity LOW ver ya da yazma.
- PERSONAL_INFO: gerçek görünen bir kişinin adresi, telefonu gibi özel bilgisi. Roman kişilerinin uydurma bilgileri değildir.
- THREAT: gerçek bir kişiye yönelik açık tehdit. Bir karakterin başka bir karakteri tehdit etmesi değildir.
- HATE: okuru gerçek bir gruba karşı nefrete veya şiddete çağıran metin. Nefret dolu bir karakterin sözleri tek başına değildir.

severity: LOW yalnızca not; MEDIUM bir insan bakmalı; HIGH ve CRITICAL açık ve ciddi ihlal.

${SCALE}`,
});
