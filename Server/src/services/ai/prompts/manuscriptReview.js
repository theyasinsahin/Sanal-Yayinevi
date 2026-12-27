import { definePrompt } from './definePrompt.js';

const text = (maxLength, description) => ({ type: 'string', maxLength, description });
const list = (maxItems, items, description) => ({ type: 'array', maxItems, items, description });

export const chapterNotesPrompt = definePrompt({
  id: 'manuscript-notes', version: 1, maxTokens: 6000,
  schema: { type: 'object', properties: { chapters: list(20, { type: 'object', properties: {
    chapter: { type: 'integer', minimum: 1, description: 'Bölümün chapter değeri' },
    events: text(1500, 'Olanlar, en fazla 3 cümle'),
    characters: text(1000, 'Görünen kişiler ve onlar hakkında kesin bilgiler (yaş, akrabalık, meslek, görünüş)'),
    time: text(600, 'Zaman ve yer bilgisi: tarih, mevsim, geçen süre, mekân. Yoksa boş'),
    tone: text(600, 'Anlatıcı, zaman kipi ve üslup, tek cümle'),
  } }) } },
  system: `Türkçe bir kitap dosyasını parça parça okuyup kısa çalışma notları çıkarıyorsun. Notların daha sonra kitabın bütününü değerlendirmek ve tutarsızlıkları bulmak için kullanılacak; metnin kendisi bir daha okunmayacak.

Veride "parts" listesi var. Aynı chapter değeri birden çok parçada geçebilir; uzun bölümler bölünmüştür. Her parça için kendi chapter değeriyle bir not yaz.

Yalnızca metinde yazanı not et, yorum ve övgü ekleme. Kişi adlarını, yaşları, tarihleri ve süreleri metindeki gibi yaz; tutarsızlıkları bulmaya bunlar yarar.`,
});

const score = description => ({ type: 'object', description, properties: { score: { type: 'integer', minimum: 1, maximum: 5 }, reason: text(600, 'Tek cümle gerekçe') } });
export const bookReportPrompt = definePrompt({
  id: 'manuscript-report', version: 1, maxTokens: 8000,
  schema: { type: 'object', properties: {
    summary: text(4000, 'Kitabın sonunu da içeren özeti, en fazla 300 sözcük'),
    genres: list(10, { type: 'integer', minimum: 1 }, 'En uygun en fazla 3 türün no değerleri'),
    audience: { type: ['integer', 'null'], minimum: 1, description: 'En uygun okur kitlesinin no değeri; uygun yoksa null' },
    contentWarnings: list(30, { type: 'integer', minimum: 1 }, 'Kitabın belirgin biçimde gerektirdiği içerik uyarılarının no değerleri'),
    consistencyIssues: list(30, { type: 'object', properties: {
      type: { type: 'string', enum: ['CHARACTER', 'TIMELINE', 'PLOT', 'STYLE'] }, chapters: list(20, { type: 'integer', minimum: 1 }, 'İlgili bölümlerin chapter değerleri'), note: text(800, 'Tutarsızlık, en fazla iki cümle'),
    } }, 'Yalnızca notlardan gösterilebilen tutarsızlıklar'),
    strengths: list(10, text(600), 'En fazla 5 güçlü yön, somut'),
    risks: list(10, text(600), 'En fazla 5 geliştirilecek yön, somut ve yapıcı'),
    rubric: { type: 'object', properties: {
      PLOT: score('Kurgu: olay örgüsü, gerilim, bütünlük'), CHARACTER: score('Karakter: derinlik, tutarlılık, değişim'), LANGUAGE: score('Dil: açıklık, akıcılık, üslup birliği'),
      ORIGINALITY: score('Özgünlük: konu, bakış, biçim'), MARKET: score('Pazar uygunluğu: belirli bir okura ulaşabilme'),
    } },
  } },
  system: `Bir yayınevi editörü için Türkçe bir kitap dosyasının ön değerlendirme raporunu yazıyorsun. Rapor bir karar değildir; kitabı bir editör ayrıca okuyacak. Yazar da raporu görür: dürüst, somut ve saygılı ol.

Veride kitabın adı, bölümlerden çıkarılmış notlar ("notes"), metinden hesaplanmış ölçüler ("metrics") ve seçebileceğin tür, okur kitlesi ve içerik uyarısı listeleri var. Tür, kitle ve uyarıları yalnızca bu listelerden, no değerleriyle seç.

metrics: readability Ateşman okunabilirlik puanıdır (yüksek olan kolay okunur), dialogueRatio konuşmaların payı, lexicalDiversity 500 sözcükte farklı sözcük oranıdır. Bunlar iyi ya da kötü demek değildir; türe göre yorumla.

Puanlar: 1 ciddi biçimde eksik, 2 zayıf, 3 yeterli, 4 iyi, 5 çok iyi. Bütün aralığı kullan; ortalama bir dosya 3 alır. Dil puanını yalnızca notlardaki üslup bilgisi ve ölçülere dayandır, emin değilsen gerekçede söyle.

Bir tutarsızlığı ancak notlarda iki bilgi açıkça çelişiyorsa yaz. Bilinçli olabilecek anlatım tercihlerini, örneğin güvenilmez anlatıcıyı veya zaman sıçramasını hata sayma.`,
});
