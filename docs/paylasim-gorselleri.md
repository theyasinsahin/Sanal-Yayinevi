# Paylaşım görselleri: envanter, araç kararı ve promptlar

Tarih: 21 Aralık 2026. Kod incelemesi `fix/third-round-feedback` dalında, `ea6f46e` üzerinde yapıldı. İlk deneme 21 Aralık 2026'da Gemini'de yapıldı: Kitap (dijital) story. Sonuca göre ışık yönü, turuncu tarifi ve kitap story yerleşimi güncellendi. Diğer promptlar henüz denenmedi.

## 1. Bugünkü durum

- `Client/public/social-share/` içindeki yedi görsel bayt bayt aynı dosya: 1600 × 1000 stok kitap fotoğrafı.
- Sistem görselin üstüne kitap adı, alıntı veya kişi adı basmıyor. Dosyayı olduğu gibi gönderiyor (`Client/src/utils/socialSharing.js`, `loadShareFile`).
- Bağlantı önizlemesinde oda dışındaki dört tür aynı `link-preview.jpg` dosyasını kullanıyor (`Server/src/routes/socialShareRoutes.js`).
- Kapaksız odalar `images/sessions/default-cover.jpg` ile paylaşılıyor. O fotoğrafta başka bir etkinliğin adı ve Netflix, eBay, Oracle yazıları okunuyor. Oda tasarımının 16:9 görseli bunun da yerine geçer.

**Sonuç:** Görsel aracı her tür için bir boş sahne üretir. Kitap adı, kapak ve alıntı metni paylaşım anında kodla basılır. Bu kod henüz yok. O yazılmadan yeni görseller herkese aynı, yazısız resim olarak gider.

## 2. Paylaşılabilen her şey

### Görselle paylaşılanlar

| Tür | Nereden paylaşılıyor | Ne zaman paylaşılamıyor | Tasarım |
| --- | --- | --- | --- |
| Dijital kitap | Kitap sayfası, kitap kartı | Taslaksa, silinmişse, yazar hesabı kapalıysa | Kitap (dijital) |
| Basılı kitap | Basılı kitap sayfası, kitap kartı | Katalog kaydı onaylı değilse | Kitap (basılı); yorum eklendiyse Kitap (basılı, yorumlu) |
| Bölüm | Okuyucu, yazar paneli | Bölüm gizliyse, kitap taslaksa | Bölüm |
| Alıntı | Alıntı kartı | Alıntı gizliyse, sahibinin profili gizliyse | Alıntı; spoiler ise Alıntı (spoiler) |
| Profil | Kendi profilin, başkasının profili | Hesap kapalıysa | Profil; gizliyse Profil (gizli) |
| Oda | Oda kartı, oda sayfası | Oda herkese açık ve etkin değilse | Oda |
| Ortak yedek | Türün görseli yüklenemezse | Yok | Betik |

### Görselsiz paylaşımlar (tasarım gerekmiyor)

- Betik içi mesajla kitap veya alıntı gönderme: kart olarak görünür.
- Alıntıyı Betik'te yeniden paylaşma.
- "Arkadaşa çiz": satırın altını çizip seçilen kişilere gösterme.
- Özel paragraf yorumu.

Baskı kampanyasının ayrı bir paylaş düğmesi yok; kampanyadaki kitap, kitap olarak paylaşılıyor.

## 3. Bütün tasarımlarda geçerli kurallar

| Kural | Hizmet ettiği ilke |
| --- | --- |
| Her karede tek ana nesne var ve nesne içeriğin türünü söylüyor | Bir bakışta tanınma |
| Tek turuncu öğe (`#FF4A1C`) var ve onun bir görevi var | Odak ve okuma sırası |
| Kâğıt zemin açık içerik, koyu zemin kapalı içerik, turuncu zemin Betik'in kendi sesi | Rengin anlam taşıması |
| Çekim tam tepeden, basılı kitapta tam karşıdan; kenarlar kadraja paralel | Kapak ve metnin yamulmadan basılması |
| Işık bütün karelerde sağ üstten geliyor | Bütün görsellerin tek seri gibi durması |
| Metin bir dikey eksene, sola hizalı; basılı kitabın story ve gönderisinde ortalı | Hızlı okuma |
| Yazılar Courier Prime ile basılır | Siteyle aynı ses |
| Dijital kitapta görüntülenme, beğeni, yorum, alıntı ve bölüm; profilde takipçi, okunma, beğeni, kitap, alıntı ve takip sayısı story ve gönderide yazar (Yasin'in kararı, 23 Aralık 2026). Sıfır olan sayı yazılmaz. Bağış tutarı yazılmaz. Bağlantı önizlemesinde sayı yoktur | Zengin kart; önizleme adresi her ziyarette değişmez |
| Story'de üstte 250, altta 300 piksel boş kalır | Uygulama düğmelerinin altında veri kalmaması |

Her görselde ayrıca Betik logosu ve site adresi bulunur. Story'de bağlantı tıklanmaz, adresin okunması gerekir. İkisi de şablonla basılır. Logonun yeri aşağıdaki kurala bağlıdır.

### Logo yerleşimi

Yasin alıntı kartındaki yerleşimi beğendi (23 Aralık 2026); bütün kartlar aynı kuralı izler.

- **Tek yer:** Tam BETİK logosu her story ve gönderide üstte, yatayda tam ortada, aynı boyda durur. Kartlar art arda görüldüğünde marka hep aynı noktada okunur.
- **Boş alan:** Logo hiçbir nesneye yaslanmaz. Altında en az kendi harf yüksekliği kadar boşluk vardır. Bunun için fotoğraflardaki nesneler aşağı alındı ve gerektiğinde küçültüldü (kitap, basılı kitap, bölüm, spoiler, profil, oda, gizli profil).
- **Eksen:** Bölüm sayfası ve spoiler sayfası logoyla aynı dikey eksene getirildi.
- **Güvenli alan:** Story'de harfler uygulamanın üst şeridinin altında başlar.
- **Karşıtlık:** Koyu zeminde harfler açık renktir. Logo kapağın veya fotoğraftaki nesnenin üstüne basılmaz.
- **Bağlantı önizlemesi:** Küçük gösterildiği için yalnız amblem kullanılır ve sağ altta imza gibi durur. Basılı kitapta raf oradan geçtiği için sağ üsttedir.

Ölçüler `shareCardPaint.js` içindeki `LOGO_STORY` ve `LOGO_POST` değerleridir. Yeni bir sahne eklenirken story'de üst 480, gönderide üst 260 piksel boş bırakılır. Aşağıdaki bölümlerde yazan yerleşim yüzdeleri fotoğrafların ilk üretimine aittir; geçerli ölçüler `SCENES` içindedir.

Bej zemin, turuncu vurgu ve daktilo yazısı bugün yapay zekâ tasarımlarında da çok görülüyor. Betik'in renkleri bunlar olduğu için değişmedi. Farkı nesnelerin kitap dünyasına ait olması, renklerin HEX koduyla sabitlenmesi ve eskitilmiş kâğıt, altın ışık, dolma kalem, kahve fincanı gibi hazır dekorun dışarıda bırakılması yaratıyor.

## 4. Araç kararı

**Seçim: Gemini uygulaması, Nano Banana 3.** "Gemini Plus" üyeliğinin Google AI Plus olduğu varsayıldı.

| Araç | Bu iş için durumu | Karar |
| --- | --- | --- |
| Gemini, Nano Banana 3 | HEX renk, çoklu referans görsel, 9:16, 4:5 ve 16:9, saydam PNG. AI Plus'ta 2K indirme ve standart kotanın iki katı | **Ana araç** |
| ChatGPT Images 2.5 | Ücretsiz hesapta da var, günlük adet açıklanmıyor | Yedek: Gemini bir nesneyi doğru kuramazsa |
| Claude Design | Pro üyelikte var. Fotoğraf değil, kodla çizilen tasarım üretir | Boş sahne için uygun değil, yazı şablonu için uygun |
| Google Flow | Aynı model, ayrıca katmanlı SVG. Günde 50, AI Plus'ta ayda ek 200 kredi | Gemini kotası biterse |
| Ideogram | Yeni hesaplara ücretsiz üretim hakkı vermiyor | Elendi |
| Recraft | Ücretsiz planda üretilenler ticari kullanılamıyor, hakları Recraft'ta | Elendi |

Bilinmesi gereken iki nokta:

- Nano Banana 3 her görsele gözle görülmeyen SynthID işareti ve C2PA kaydı ekliyor. Görsel yapay zekâ gibi durmasa da nasıl üretildiği anlaşılabilir.
- Google görsel için sabit bir günlük adet yayımlamıyor. Kota 5 saatte bir yenileniyor, haftalık bir üst sınırı da var. Gemini'de Settings, Usage Limits ekranından izlenir.

### Üretim sırası

1. Gemini'de Images'ı aç, **Kitap (dijital) story** promptuyla başla. Dört aday iste, birini seç.
2. Diğer tasarımların story görsellerinde seçtiğin görseli ekle, promptun başına şunu koy:

   ```text
   Image 1 is a style reference only: match its light, colour palette, surface tone and shadow direction. Do not copy its objects, its camera angle or its layout.
   ```

3. Gönderi ve önizleme boyutlarında o tasarımın onaylı story görselini ekle. Bu promptlar zaten ona göre yazıldı. Üç story ise başka bir sahnenin devamıdır, üslup cümlesi yerine o sahnenin onaylı story'si eklenir: "Kitap (basılı, yorumlu)" için "Kitap (basılı)", "Alıntı" için "Bölüm", "Alıntı (spoiler)" için "Alıntı".
4. Her tasarım için yeni sohbet aç; uzun sohbet kotayı daha hızlı tüketir.
5. "Download full size" ile indir. Önizleme görseli 1200 × 675 ölçüsüne küçültülüp üstten ve alttan 22'şer piksel kırpılır, sonuç 1200 × 630 olur.

Bugünkü kod yalnızca story ve bağlantı önizlemesi boyutlarını kullanıyor. 4:5 gönderi boyutu, paylaşım penceresine yeni bir seçenek eklenince işe yarar; önce diğer iki boyutu üretmek mantıklı.

### Letterboxd incelemesi (basılı kitap için)

- **Story:** 2020 tarihli bir incelemedeki ekran görüntüsünde ortada büyük afiş, altında film adı, yönetmen ve "on Letterboxd" imzası var. Zemin sakin ve koyu, başka nesne yok. Güncel sürümde aynı olup olmadığı doğrulanmadı.
- **Bağlantı önizlemesi:** 21 Aralık 2026'da Parasite sayfası incelendi. Görsel 1200 × 675, filmden tam kadraj bir kare ve üstünde yazı yok.
- **Alınan:** büyük ve ortalı kapak, üç satır bilgi, altta imza, dekorsuz sahne.
- **Alınmayan:** koyu zemin. Bu seride koyu zemin kapalı içerik demek.
- İlk tasarım olan ataşlı katalog kartı bırakıldı: yayımlanmış kitabı taslak gibi gösteriyordu, karttaki deliğin de anlamı anlaşılmıyordu. Profil kartındaki delik aynı nedenle kaldırıldı.

### Basılı kitapta puan ve yorum seçimi

Paylaşım penceresinde iki ayrı kutu bulunur: **Puanımı ekle** ve **Yorumumu ekle**. İkisi de kapalı gelir. Kutular yalnızca kişinin o kitap için kendi okuma kaydı varsa görünür. Bu kutular henüz kodlanmadı.

| Puan | Yorum | Story ve gönderi sahnesi | Önizleme sahnesi |
| --- | --- | --- | --- |
| Kapalı | Kapalı | Kitap (basılı) | Kitap (basılı) |
| Açık | Kapalı | Kitap (basılı); puan yayınevi satırının yerine geçer | Kitap (basılı) |
| Kapalı | Açık | Kitap (basılı, yorumlu) | Kitap (basılı), yorumun ilk 110 karakteri |
| Açık | Açık | Kitap (basılı, yorumlu); puan yorumun üstünde | Kitap (basılı), puan ve yorumun ilk 110 karakteri |

- Tek sahne yetmiyor: yorum 3000 karaktere kadar çıkabiliyor, büyük kapaklı sahnede rafın altında buna yer yok.
- Yıldızlar mürekkep renginde ve yarım adımlı basılır. Turuncu yalnızca rafta kalır.
- Kitaplığı veya profili gizli olan kişi kutuyu açarsa o puan ve yorum görselde herkese açılmış olur. Pencerede bunu söyleyen kısa bir uyarı gerekir.
- Yorumlarda alıntılardaki gibi bir spoiler işareti yok. Kişi görseli paylaşmadan önce önizlemede görmeli.
- Puanlı veya yorumlu bağlantı önizlemesi için bağlantının okuma kaydını da taşıması gerekir. Bugünkü bağlantı yalnızca kitabı gösteriyor.

### Alıntı neden bölüm sahnesine taşındı

- İlk alıntı tasarımı makasla kesilmiş tek bir kâğıttı. Bölümdeki açık kitabın yanında bağlamı kopuk duruyordu.
- Bölüm, alıntı ve spoiler artık aynı kitabı kullanır: bölüm sağ sayfada başlar, alıntı sol sayfada durur, spoiler'da o sayfa bantla kapalıdır.
- Üretim sırası bu yüzden önemli: önce Bölüm, sonra Alıntı, sonra Alıntı (spoiler).
- Sayfa kupürden dar olduğu için alıntı 480 karakterde kesilir, önizlemede 180 karakterde. Alıntının tamamı bağlantıda okunur.

### Skill ve plugin değerlendirmesi

| Aday | Değerlendirme |
| --- | --- |
| frontend-design (Anthropic) | **Önerilen.** Yapay zekâ tasarım alışkanlıklarını tek tek sayıp engelliyor. Yazı şablonu kodlanırken işe yarar, dış bağlantısı yok |
| Design (Anthropic) | Tasarım eleştirisi yararlı ama Slack, Asana, Linear gibi gerekmeyen bağlantılarla geliyor |
| canvas-design (Anthropic) | Serbest poster üretmek için; sabit ölçülü şablona uymuyor |
| banana-claude | Claude Code içinden Gemini görseli üretiyor ama ayrıca ücretli Gemini API anahtarı istiyor, üyelik yetmiyor |
| Canva, posts.design | Ayrı hesap gerekiyor, Betik'in tasarım diline katkısı yok |

### Kaynaklar

- [Google: Nano Banana 3 duyurusu](https://blog.google/innovation-and-ai/models-and-research/gemini-models/nano-banana-3/)
- [Google Cloud: Nano Banana 3 prompt rehberi, 9 Aralık 2026](https://cloud.google.com/blog/products/ai-machine-learning/ultimate-prompting-guide-for-nano-banana)
- [Gemini kullanım sınırları](https://support.google.com/gemini/answer/16275805?hl=en) ve [görsel üretme, indirme çözünürlükleri](https://support.google.com/gemini/answer/14286560?hl=en)
- [Google Flow kredileri](https://support.google.com/flow/answer/16526234?hl=en)
- [OpenAI: ChatGPT Images 2.5](https://openai.com/index/introducing-chatgpt-images-2-5/)
- [Claude Design yardım sayfası](https://support.claude.com/en/articles/14604416-get-started-with-claude-design)
- [Ideogram planları](https://docs.ideogram.ai/plans-and-pricing/available-plans) ve [Recraft koşulları](https://www.recraft.ai/terms)
- Letterboxd: [story duyurusu](https://x.com/letterboxd/status/1231036569525448705), [ekran görüntülü inceleme](https://ixd.prattsi.org/2020/09/design-critique-letterboxd-iphone-app/)
- [frontend-design](https://github.com/anthropics/claude-plugins-official/tree/main/plugins/frontend-design) ve [banana-claude](https://github.com/AgriciDaniel/banana-claude)

## 5. Tasarımlar ve promptlar

### 5.1 Kitap (dijital)

- **Paylaşım türü:** BOOK, dijital
- **Nesne:** Kapağı boş bir kitap ve kitaptan çıkan turuncu ayraç kurdelesi
- **Neden bu nesne:** Kapak zaten kitabın kendi görseli, en büyük alanı o alır. Kurdele Betik logosundaki kurdeleyle aynı köşeden, aynı çatal kesimle iner ve gözü başlığa götürür. Story'de kitap adı ve yazar kurdelenin yanına dizilir.
- **Turuncunun görevi:** Ayraç kurdelesi: kapaktan başlığa giden okuma yönü
- **Kural:** Taslak kitap paylaşılamaz. Görüntülenme, beğeni, yorum, alıntı ve bölüm sayısı kapağın sağında durur; bağış tutarı yazılmaz.

| Veri | Not |
| --- | --- |
| Kapak görseli | imageUrl; yoksa boş kapağa başlık basılır |
| Kitap adı | En çok 3 satır, sonra … |
| Yazar adı | fullName |
| Birinci tür | Ör. "Roman" |
| Yazım durumu | "Yazılıyor" veya "Tamamlandı" |

**Story / Durum** (9:16 üret, 1080 × 1920). Dosya: `kitap-story.png`

Yerleşim, soldan x ve üstten y, yüzde: Kapak (x 10, y 20.5, en 51.5, boy 47); Kitap adı (x 26, y 70.5, en 65, boy 8.5); Yazar, tür, durum (x 26, y 79.8, en 50, boy 4).

```text
Generate a vertical 9:16 photograph.

One closed paperback book with a blank front cover in 2:3 proportion, about 2 cm thick, lying face up. A flat ribbon bookmark of matte cotton tape in #FF4A1C, 1.5 cm wide, without sheen or edge stitching, its end cut into a clean V notch, comes out from between the pages. The ribbon is the only coloured element.

Composition: The book sits in the upper part of the frame, its left edge 10% in from the left, 52% of the frame wide, its top edge 20% down. The ribbon leaves the book at its bottom edge, close to the spine on the left, and hangs 16% of the frame height below it. The rest of the frame is empty surface. The top 12% and the bottom 16% of the frame are plain surface.

The surface is matte paperboard in #E7E0D0, filling the frame. The objects on it are #FBF8F2, their edges and folds #D9CFBB. The surface has the same tone in all four corners. The #FF4A1C is a bright, flat, vivid red-orange. It stays matte and does not darken toward red or brown. The paper is real uncoated book stock: fine fibre visible up close, crisp cut edges, believable thickness, new and clean.

Shot straight down from a copy stand: the lens is exactly perpendicular to the surface, so every straight edge runs parallel to the frame and nothing converges. Neutral daylight, 5200K, from a window at the upper right. Each object casts one short, soft shadow toward the lower left. Everything from edge to edge is in sharp focus.

Every sheet, cover and card is completely blank, evenly lit and even in tone, because type is set over it later. The image contains no letters, numbers, logos, lines or marks other than those described.

Avoid: aged or stained paper, sepia or golden light, vignette, background blur, glow, gradients, extra props, hands.
```

**Gönderi** (4:5 üret, 1080 × 1350). Dosya: `kitap-gonderi.png`

Yerleşim, soldan x ve üstten y, yüzde: Kapak (x 8, y 9, en 48, boy 57.6); Kitap adı (x 10, y 74, en 80, boy 10); Yazar, tür, durum (x 10, y 85, en 56, boy 4).

```text
Image 1 is the approved 9:16 version. Keep its objects, paper, light and colours exactly; only the canvas and the arrangement change.

Generate a vertical 4:5 photograph.

One closed paperback book with a blank front cover in 2:3 proportion, about 2 cm thick, lying face up. A flat ribbon bookmark of matte cotton tape in #FF4A1C, 1.5 cm wide, without sheen or edge stitching, its end cut into a clean V notch, comes out from between the pages. The ribbon is the only coloured element.

Composition: The book sits at the left, its left edge 8% in, 48% of the frame wide, its top edge 9% down. The ribbon leaves the book at its bottom edge, close to the spine on the left, and hangs 6% of the frame height below it. The right side and the bottom 20% of the frame are empty surface.

The surface is matte paperboard in #E7E0D0, filling the frame. The objects on it are #FBF8F2, their edges and folds #D9CFBB. The surface has the same tone in all four corners. The #FF4A1C is a bright, flat, vivid red-orange. It stays matte and does not darken toward red or brown. The paper is real uncoated book stock: fine fibre visible up close, crisp cut edges, believable thickness, new and clean.

Shot straight down from a copy stand: the lens is exactly perpendicular to the surface, so every straight edge runs parallel to the frame and nothing converges. Neutral daylight, 5200K, from a window at the upper right. Each object casts one short, soft shadow toward the lower left. Everything from edge to edge is in sharp focus.

Every sheet, cover and card is completely blank, evenly lit and even in tone, because type is set over it later. The image contains no letters, numbers, logos, lines or marks other than those described.

Avoid: aged or stained paper, sepia or golden light, vignette, background blur, glow, gradients, extra props, hands.
```

**Bağlantı önizlemesi** (16:9 üret, 1200 × 630). Dosya: `kitap-onizleme.png`

Yerleşim, soldan x ve üstten y, yüzde: Kapak (x 7, y 9, en 25, boy 66); Kitap adı (x 39, y 27, en 54, boy 26); Yazar, tür, durum (x 39, y 58, en 50, boy 8).

```text
Image 1 is the approved 9:16 version. Keep its objects, paper, light and colours exactly; only the canvas and the arrangement change.

Generate a horizontal 16:9 photograph.

One closed paperback book with a blank front cover in 2:3 proportion, about 2 cm thick, lying face up. A flat ribbon bookmark of matte cotton tape in #FF4A1C, 1.5 cm wide, without sheen or edge stitching, its end cut into a clean V notch, comes out from between the pages. The ribbon is the only coloured element.

Composition: The book is upright at the left, its left edge 7% in, its top edge 9% down, 66% of the frame high. The ribbon leaves the book only at its bottom edge, close to the spine on the left, and hangs straight down for 12% of the frame height; its V-notched end is fully visible with clear surface below it. The other three edges of the book are clean. The right 62% of the frame is empty surface. Keep the top 6% and the bottom 6% of the frame free of anything important, because they are cropped.

The surface is matte paperboard in #E7E0D0, filling the frame. The objects on it are #FBF8F2, their edges and folds #D9CFBB. The surface has the same tone in all four corners. The #FF4A1C is a bright, flat, vivid red-orange. It stays matte and does not darken toward red or brown. The paper is real uncoated book stock: fine fibre visible up close, crisp cut edges, believable thickness, new and clean.

Shot straight down from a copy stand: the lens is exactly perpendicular to the surface, so every straight edge runs parallel to the frame and nothing converges. Neutral daylight, 5200K, from a window at the upper right. Each object casts one short, soft shadow toward the lower left. Everything from edge to edge is in sharp focus.

Every sheet, cover and card is completely blank, evenly lit and even in tone, because type is set over it later. The image contains no letters, numbers, logos, lines or marks other than those described.

Avoid: aged or stained paper, sepia or golden light, vignette, background blur, glow, gradients, extra props, hands.
```

### 5.2 Kitap (basılı)

- **Paylaşım türü:** BOOK, basılı katalog
- **Nesne:** Kitapçı rafında, kapağı öne dönük duran bitmiş kitap
- **Neden bu nesne:** Kapağı öne dönük kitap yayımlanmış ve satışta demektir. Dijital kitap masada, okunurken yatar; basılı kitap rafta ayakta durur. Düzen Letterboxd'ın film paylaşımından: ortada büyük kapak, altında ad, yazar ve imza.
- **Turuncunun görevi:** Rafın ön kenarı: kitabı taşır, kapakla bilgiyi ayırır
- **Kural:** Yalnızca onaylı katalog kaydı paylaşılır. ISBN ve çevirmen görselde yer almaz, kitap sayfasında durur. Satın alma bağlantısı ve kaydı ekleyen kişi de yazılmaz.

| Veri | Not |
| --- | --- |
| Kapak görseli | imageUrl; yoksa boş kapağa başlık basılır |
| Kitap adı | En çok 2 satır, ortalı |
| Yazar adı | printedAuthor |
| Yayınevi ve yıl | publisher, publicationYear; tek satır |
| Okurun puanı | İsteğe bağlı. Yıldızlar ve @kullanıcı, yayınevi satırının yerine geçer |
| İmza | "Betik'te" ve logo |

**Story / Durum** (9:16 üret, 1080 × 1920). Dosya: `basili-story.png`

Yerleşim, soldan x ve üstten y, yüzde: Kapak (x 24, y 14, en 52, boy 43.9); Kitap adı (x 12, y 62.5, en 76, boy 9.5); Yazar, yayınevi, yıl (x 20, y 73, en 60, boy 5.5); İmza (x 38, y 79.8, en 24, boy 4).

```text
Generate a vertical 9:16 photograph.

One finished hardback book, newly printed and bound, stands upright on a shelf with its front cover facing the viewer, the way a bookshop displays a title face-out. The front cover is a blank, perfect rectangle in 2:3 proportion with crisp square board corners and a narrow pressed hinge groove running down its left side. Above its top edge a thin strip of the white page block is visible between the boards, so the book reads as thick, solid and complete. The shelf is one straight painted board that runs out of the frame on both sides. Its front edge is solid matte #FF4A1C and is the only coloured element. The book is alone on the shelf.

Composition: The book is centred horizontally, 52% of the frame wide, its top edge 14% down, its bottom edge 58% down where it rests on the shelf. The orange front edge of the shelf is a thin horizontal band, 2% of the frame high, directly under the book. The wall below the shelf is empty. The top 12% and the bottom 16% of the frame are plain surface.

The wall behind the shelf is smooth and matte in #E7E0D0 and fills the frame above and below the shelf. The book is #FBF8F2 bookcloth with a fine, even weave, new and clean. The surface has the same tone in all four corners. The #FF4A1C is a bright, flat, vivid red-orange. It stays matte and does not darken toward red or brown.

Straight front view with a shift lens: the camera faces the cover squarely, vertical lines stay vertical, horizontal lines stay horizontal, and nothing converges. Neutral daylight, 5200K, from a window at the upper right. The book casts one short, soft shadow on the wall toward the lower left and a thin contact shadow where it meets the shelf. Everything is in sharp focus.

Every sheet, cover and card is completely blank, evenly lit and even in tone, because type is set over it later. The image contains no letters, numbers, logos, lines or marks other than those described.

Avoid: aged or stained paper, sepia or golden light, vignette, background blur, glow, gradients, extra props, hands. Extra things to leave out: other books, bookends, plants, wood grain.
```

**Gönderi** (4:5 üret, 1080 × 1350). Dosya: `basili-gonderi.png`

Yerleşim, soldan x ve üstten y, yüzde: Kapak (x 26, y 8, en 48, boy 57.6); Kitap adı (x 12, y 72.5, en 76, boy 8.5); Yazar, yayınevi, yıl (x 24, y 82, en 52, boy 5); İmza (x 40, y 88.5, en 20, boy 4.5).

```text
Image 1 is the approved 9:16 version. Keep its objects, paper, light and colours exactly; only the canvas and the arrangement change.

Generate a vertical 4:5 photograph.

One finished hardback book, newly printed and bound, stands upright on a shelf with its front cover facing the viewer, the way a bookshop displays a title face-out. The front cover is a blank, perfect rectangle in 2:3 proportion with crisp square board corners and a narrow pressed hinge groove running down its left side. Above its top edge a thin strip of the white page block is visible between the boards, so the book reads as thick, solid and complete. The shelf is one straight painted board that runs out of the frame on both sides. Its front edge is solid matte #FF4A1C and is the only coloured element. The book is alone on the shelf.

Composition: The book is centred horizontally, 48% of the frame wide, its top edge 8% down, its bottom edge 66% down where it rests on the shelf. The orange front edge of the shelf is a thin horizontal band, 3% of the frame high, directly under the book. The wall below the shelf is empty.

The wall behind the shelf is smooth and matte in #E7E0D0 and fills the frame above and below the shelf. The book is #FBF8F2 bookcloth with a fine, even weave, new and clean. The surface has the same tone in all four corners. The #FF4A1C is a bright, flat, vivid red-orange. It stays matte and does not darken toward red or brown.

Straight front view with a shift lens: the camera faces the cover squarely, vertical lines stay vertical, horizontal lines stay horizontal, and nothing converges. Neutral daylight, 5200K, from a window at the upper right. The book casts one short, soft shadow on the wall toward the lower left and a thin contact shadow where it meets the shelf. Everything is in sharp focus.

Every sheet, cover and card is completely blank, evenly lit and even in tone, because type is set over it later. The image contains no letters, numbers, logos, lines or marks other than those described.

Avoid: aged or stained paper, sepia or golden light, vignette, background blur, glow, gradients, extra props, hands. Extra things to leave out: other books, bookends, plants, wood grain.
```

**Bağlantı önizlemesi** (16:9 üret, 1200 × 630). Dosya: `basili-onizleme.png`

Yerleşim, soldan x ve üstten y, yüzde: Kapak (x 9, y 11, en 27, boy 72); Kitap adı (x 43, y 24, en 50, boy 22); Yazar, yayınevi, yıl (x 43, y 49, en 46, boy 9); İmza (x 43, y 64, en 16, boy 9).

```text
Image 1 is the approved 9:16 version. Keep its objects, paper, light and colours exactly; only the canvas and the arrangement change.

Generate a horizontal 16:9 photograph.

One finished hardback book, newly printed and bound, stands upright on a shelf with its front cover facing the viewer, the way a bookshop displays a title face-out. The front cover is a blank, perfect rectangle in 2:3 proportion with crisp square board corners and a narrow pressed hinge groove running down its left side. Above its top edge a thin strip of the white page block is visible between the boards, so the book reads as thick, solid and complete. The shelf is one straight painted board that runs out of the frame on both sides. Its front edge is solid matte #FF4A1C and is the only coloured element. The book is alone on the shelf.

Composition: The book stands in the left part of the frame, its left edge 9% in, 27% of the frame wide, its top edge 11% down, its bottom edge 83% down where it rests on the shelf. The orange front edge of the shelf is a thin horizontal band, 4% of the frame high, directly under the book and across the full width. The wall to the right of the book is empty. Keep the top 6% and the bottom 6% of the frame free of anything important, because they are cropped.

The wall behind the shelf is smooth and matte in #E7E0D0 and fills the frame above and below the shelf. The book is #FBF8F2 bookcloth with a fine, even weave, new and clean. The surface has the same tone in all four corners. The #FF4A1C is a bright, flat, vivid red-orange. It stays matte and does not darken toward red or brown.

Straight front view with a shift lens: the camera faces the cover squarely, vertical lines stay vertical, horizontal lines stay horizontal, and nothing converges. Neutral daylight, 5200K, from a window at the upper right. The book casts one short, soft shadow on the wall toward the lower left and a thin contact shadow where it meets the shelf. Everything is in sharp focus.

Every sheet, cover and card is completely blank, evenly lit and even in tone, because type is set over it later. The image contains no letters, numbers, logos, lines or marks other than those described.

Avoid: aged or stained paper, sepia or golden light, vignette, background blur, glow, gradients, extra props, hands. Extra things to leave out: other books, bookends, plants, wood grain.
```

### 5.3 Kitap (basılı, yorumlu)

- **Paylaşım türü:** BOOK, basılı katalog; paylaşan kişi yorumunu eklediyse
- **Nesne:** Aynı raf ve aynı kitap; kitap küçülür, rafın altı yoruma kalır
- **Neden bu nesne:** Bu paylaşımda söz okurun. Kitap neyin okunduğunu söyleyecek kadar yer alır, en büyük alan yorumundur.
- **Turuncunun görevi:** Rafın ön kenarı: üstü kitap, altı okurun sözü
- **Kural:** Yalnızca kişinin kendi yorumu ve puanı eklenebilir. İkisi de kapalı gelir, kişi ayrı ayrı açar. Bağlantı önizlemesinde bu sahne kullanılmaz; oradaki dar alan için "Kitap (basılı)" önizlemesi yeter.

| Veri | Not |
| --- | --- |
| Kapak görseli | Küçük, solda |
| Kitap adı, yazar | Kapağın sağında; ad en çok 3 satır |
| Yorum | Okurun kendi yorumu. 160, 260 ve 380 karaktere kadar üç punto; daha uzunu son tam kelimede … ile kesilir |
| Puan | Yalnızca puan da seçildiyse, yorumun üstünde |
| Okurun kullanıcı adı | @kullanıcı |
| İmza | "Betik'te" ve logo |

**Story / Durum** (9:16 üret, 1080 × 1920). Dosya: `basili-yorum-story.png`

Yerleşim, soldan x ve üstten y, yüzde: Kapak (x 9, y 14, en 26, boy 22); Kitap adı (x 40, y 17, en 51, boy 10.5); Yazar (x 40, y 29, en 51, boy 3); Puan (isteğe bağlı) (x 9, y 42, en 40, boy 3); Yorum (x 9, y 47.5, en 82, boy 28); @kullanıcı (x 9, y 79.8, en 45, boy 4); İmza (x 67, y 79.8, en 24, boy 4).

```text
Image 1 is the approved scene of this book on this shelf. Keep the same book, wall, shelf, orange edge, light and front view exactly; only the size and position of the book and the height of the shelf change.

Generate a vertical 9:16 photograph.

One finished hardback book, newly printed and bound, stands upright on a shelf with its front cover facing the viewer, the way a bookshop displays a title face-out. The front cover is a blank, perfect rectangle in 2:3 proportion with crisp square board corners and a narrow pressed hinge groove running down its left side. Above its top edge a thin strip of the white page block is visible between the boards, so the book reads as thick, solid and complete. The shelf is one straight painted board that runs out of the frame on both sides. Its front edge is solid matte #FF4A1C and is the only coloured element. The book is alone on the shelf.

Composition: The book stands in the left part of the frame, its left edge 9% in, 26% of the frame wide, its top edge 14% down, its bottom edge 36% down where it rests on the shelf. The orange front edge of the shelf is a thin horizontal band, 2% of the frame high, directly under the book and across the full width. The wall to the right of the book and the whole wall below the shelf are empty. The top 12% and the bottom 16% of the frame are plain surface.

The wall behind the shelf is smooth and matte in #E7E0D0 and fills the frame above and below the shelf. The book is #FBF8F2 bookcloth with a fine, even weave, new and clean. The surface has the same tone in all four corners. The #FF4A1C is a bright, flat, vivid red-orange. It stays matte and does not darken toward red or brown.

Straight front view with a shift lens: the camera faces the cover squarely, vertical lines stay vertical, horizontal lines stay horizontal, and nothing converges. Neutral daylight, 5200K, from a window at the upper right. The book casts one short, soft shadow on the wall toward the lower left and a thin contact shadow where it meets the shelf. Everything is in sharp focus.

Every sheet, cover and card is completely blank, evenly lit and even in tone, because type is set over it later. The image contains no letters, numbers, logos, lines or marks other than those described.

Avoid: aged or stained paper, sepia or golden light, vignette, background blur, glow, gradients, extra props, hands. Extra things to leave out: other books, bookends, plants, wood grain.
```

**Gönderi** (4:5 üret, 1080 × 1350). Dosya: `basili-yorum-gonderi.png`

Yerleşim, soldan x ve üstten y, yüzde: Kapak (x 8, y 8, en 24, boy 28.8); Kitap adı (x 37, y 12, en 55, boy 14); Yazar (x 37, y 28, en 55, boy 4); Puan (isteğe bağlı) (x 8, y 44, en 40, boy 4); Yorum (x 8, y 51, en 84, boy 32); @kullanıcı (x 8, y 87.5, en 45, boy 5); İmza (x 68, y 87.5, en 24, boy 5).

```text
Image 1 is the approved 9:16 version. Keep its objects, paper, light and colours exactly; only the canvas and the arrangement change.

Generate a vertical 4:5 photograph.

One finished hardback book, newly printed and bound, stands upright on a shelf with its front cover facing the viewer, the way a bookshop displays a title face-out. The front cover is a blank, perfect rectangle in 2:3 proportion with crisp square board corners and a narrow pressed hinge groove running down its left side. Above its top edge a thin strip of the white page block is visible between the boards, so the book reads as thick, solid and complete. The shelf is one straight painted board that runs out of the frame on both sides. Its front edge is solid matte #FF4A1C and is the only coloured element. The book is alone on the shelf.

Composition: The book stands in the left part of the frame, its left edge 8% in, 24% of the frame wide, its top edge 8% down, its bottom edge 37% down where it rests on the shelf. The orange front edge of the shelf is a thin horizontal band, 2.5% of the frame high, directly under the book and across the full width. The wall to the right of the book and the whole wall below the shelf are empty.

The wall behind the shelf is smooth and matte in #E7E0D0 and fills the frame above and below the shelf. The book is #FBF8F2 bookcloth with a fine, even weave, new and clean. The surface has the same tone in all four corners. The #FF4A1C is a bright, flat, vivid red-orange. It stays matte and does not darken toward red or brown.

Straight front view with a shift lens: the camera faces the cover squarely, vertical lines stay vertical, horizontal lines stay horizontal, and nothing converges. Neutral daylight, 5200K, from a window at the upper right. The book casts one short, soft shadow on the wall toward the lower left and a thin contact shadow where it meets the shelf. Everything is in sharp focus.

Every sheet, cover and card is completely blank, evenly lit and even in tone, because type is set over it later. The image contains no letters, numbers, logos, lines or marks other than those described.

Avoid: aged or stained paper, sepia or golden light, vignette, background blur, glow, gradients, extra props, hands. Extra things to leave out: other books, bookends, plants, wood grain.
```

### 5.4 Bölüm

- **Paylaşım türü:** CHAPTER
- **Nesne:** Bölüm başında açık duran kitap; sol sayfa kadrajdan taşıyor
- **Neden bu nesne:** Bölüm bütünün parçasıdır. Kesilen sol sayfa öncesinin olduğunu söyler, boş sağ sayfa ise bölüm başlığının yeridir.
- **Turuncunun görevi:** Sayfa kenarındaki dizin etiketi: bölümün kitaptaki yeri
- **Kural:** Gizli bölüm paylaşılamaz. Kitapta içerik uyarısı olsa da ilk cümleler yazılır; okuyucuda da aynı metin açıktır (31 Aralık 2026).

| Veri | Not |
| --- | --- |
| Yazar adı ve kitap adı | Sayfanın üst başlığında, küçük puntoyla; solda yazar, sağda kitap |
| Bölüm adı | Ortada, en çok 3 satır. Bölüm sırası yazılmaz |
| Bölümün başı | Kitap puntosunda (Literata), iki yana yaslı; sayfa dolana kadar, en çok 1300 karakter |

**Story / Durum** (9:16 üret, 1080 × 1920). Dosya: `bolum-story.png`

Yerleşim, soldan x ve üstten y, yüzde: Bölüm sırası (x 26, y 22, en 40, boy 3); Bölüm adı (x 26, y 27, en 58, boy 14); İlk cümleler (x 26, y 45, en 58, boy 22); Kitap adı, yazar (x 26, y 73, en 58, boy 5).

```text
Generate a vertical 9:16 photograph.

One thick hardback book lying open and flat. The left page runs out of the frame, the right page is fully visible and blank. The gutter between the pages falls into soft natural shadow and the page edges of the block show at the right as thin even layers. One small rectangular paper index tab in #FF4A1C is stuck to the outer edge of the right page and sticks out by 1 cm. The tab is the only coloured element.

Composition: The gutter runs vertically 16% in from the left edge of the frame. The right page fills the area from the gutter to 92% of the frame width and from 12% to 84% of the frame height. The tab sits on the page's outer edge at 24% of the frame height. The top 12% and the bottom 16% of the frame are plain surface.

The surface is matte paperboard in #E7E0D0, filling the frame. The objects on it are #FBF8F2, their edges and folds #D9CFBB. The surface has the same tone in all four corners. The #FF4A1C is a bright, flat, vivid red-orange. It stays matte and does not darken toward red or brown. The paper is real uncoated book stock: fine fibre visible up close, crisp cut edges, believable thickness, new and clean.

Shot straight down from a copy stand: the lens is exactly perpendicular to the surface, so every straight edge runs parallel to the frame and nothing converges. Neutral daylight, 5200K, from a window at the upper right. Each object casts one short, soft shadow toward the lower left. Everything from edge to edge is in sharp focus.

Every sheet, cover and card is completely blank, evenly lit and even in tone, because type is set over it later. The image contains no letters, numbers, logos, lines or marks other than those described.

Avoid: aged or stained paper, sepia or golden light, vignette, background blur, glow, gradients, extra props, hands.
```

**Gönderi** (4:5 üret, 1080 × 1350). Dosya: `bolum-gonderi.png`

Yerleşim, soldan x ve üstten y, yüzde: Bölüm sırası (x 25, y 17, en 40, boy 4); Bölüm adı (x 25, y 23, en 60, boy 16); İlk cümleler (x 25, y 44, en 60, boy 28); Kitap adı, yazar (x 25, y 81, en 60, boy 6).

```text
Image 1 is the approved 9:16 version. Keep its objects, paper, light and colours exactly; only the canvas and the arrangement change.

Generate a vertical 4:5 photograph.

One thick hardback book lying open and flat. The left page runs out of the frame, the right page is fully visible and blank. The gutter between the pages falls into soft natural shadow and the page edges of the block show at the right as thin even layers. One small rectangular paper index tab in #FF4A1C is stuck to the outer edge of the right page and sticks out by 1 cm. The tab is the only coloured element.

Composition: The gutter runs vertically 16% in from the left edge of the frame. The right page fills the area from the gutter to 93% of the frame width and from 7% to 93% of the frame height. The tab sits on the page's outer edge at 20% of the frame height.

The surface is matte paperboard in #E7E0D0, filling the frame. The objects on it are #FBF8F2, their edges and folds #D9CFBB. The surface has the same tone in all four corners. The #FF4A1C is a bright, flat, vivid red-orange. It stays matte and does not darken toward red or brown. The paper is real uncoated book stock: fine fibre visible up close, crisp cut edges, believable thickness, new and clean.

Shot straight down from a copy stand: the lens is exactly perpendicular to the surface, so every straight edge runs parallel to the frame and nothing converges. Neutral daylight, 5200K, from a window at the upper right. Each object casts one short, soft shadow toward the lower left. Everything from edge to edge is in sharp focus.

Every sheet, cover and card is completely blank, evenly lit and even in tone, because type is set over it later. The image contains no letters, numbers, logos, lines or marks other than those described.

Avoid: aged or stained paper, sepia or golden light, vignette, background blur, glow, gradients, extra props, hands.
```

**Bağlantı önizlemesi** (16:9 üret, 1200 × 630). Dosya: `bolum-onizleme.png`

Yerleşim, soldan x ve üstten y, yüzde: Bölüm sırası (x 37, y 24, en 30, boy 6); Bölüm adı (x 37, y 33, en 50, boy 28); Kitap adı, yazar (x 37, y 70, en 50, boy 9).

```text
Image 1 is the approved 9:16 version. Keep its objects, paper, light and colours exactly; only the canvas and the arrangement change.

Generate a horizontal 16:9 photograph.

One thick hardback book lying open and flat. The left page runs out of the frame, the right page is fully visible and blank. The gutter between the pages falls into soft natural shadow and the page edges of the block show at the right as thin even layers. One small rectangular paper index tab in #FF4A1C is stuck to the outer edge of the right page and sticks out by 1 cm. The tab is the only coloured element.

Composition: The gutter runs vertically 30% in from the left edge of the frame. The right page fills the area from the gutter to 94% of the frame width and runs out of the frame at the bottom. Its top edge is 9% down. The tab sits on the page's outer edge at 28% of the frame height. Keep the top 6% and the bottom 6% of the frame free of anything important, because they are cropped.

The surface is matte paperboard in #E7E0D0, filling the frame. The objects on it are #FBF8F2, their edges and folds #D9CFBB. The surface has the same tone in all four corners. The #FF4A1C is a bright, flat, vivid red-orange. It stays matte and does not darken toward red or brown. The paper is real uncoated book stock: fine fibre visible up close, crisp cut edges, believable thickness, new and clean.

Shot straight down from a copy stand: the lens is exactly perpendicular to the surface, so every straight edge runs parallel to the frame and nothing converges. Neutral daylight, 5200K, from a window at the upper right. Each object casts one short, soft shadow toward the lower left. Everything from edge to edge is in sharp focus.

Every sheet, cover and card is completely blank, evenly lit and even in tone, because type is set over it later. The image contains no letters, numbers, logos, lines or marks other than those described.

Avoid: aged or stained paper, sepia or golden light, vignette, background blur, glow, gradients, extra props, hands.
```

### 5.5a Alıntı (kullanılan sahne)

Yasin'in 23 Aralık 2026'da gönderdiği örnekteki yön: kitap sayfasının yakın çekimi, üstünde sarı fosforlu kalemle işaretlenmiş serif alıntı, altında "— Yazar". Aşağıdaki promptlarla üretilen boş kâğıtlar kullanımdadır: `alinti-story.jpg`, `alinti-gonderi.jpg` ve sunucudaki `alinti.jpg`. Fosforlu şerit, alıntı ve ad paylaşım anında kodla basılır (`drawHighlightedQuote`); şeritlerin boyu her alıntıda satırlara göre değiştiği için görselin içinde olamaz. Alıntı 76 puntodan 30'a kadar sığdığı en büyük boyda basılır, daha uzunu son tam kelimede … ile kesilir. Önceki sahne (5.5) artık kullanılmıyor.

Her promptta örnek görsel "Image 1" olarak eklenir. Önce story üretilir; gönderi ve önizlemede onaylanan story görseli de eklenip prompta "Keep the paper of the approved version" yazılabilir.

**Story / Durum** (1080 × 1920). Dosya: `alinti-story.png`

```text
Image 1 is a style reference only. Match its paper, its light and its mood. Do not copy its words, its yellow highlight or any readable letter.

Generate a vertical 9:16 photograph.

A close-up of one page of a real printed book, seen from straight above. The page fills the whole frame from edge to edge; no page edge, binding, table or other object is visible. The page is blank on this side.

Paper: thick uncoated book stock in a warm grey-beige, about #CFC6B8, with a clearly visible fine grain and small irregular fibres. Very faint lines of print from the reverse side show through as soft, blurred horizontal grey bands at about 6% strength. They are never readable and read as texture, not as text.

Light: soft daylight from the upper left, falling slightly across the paper so that the grain casts tiny shadows. The page is brightest in the upper centre and gently darker toward the right and bottom edges, like a phone photo of a page beside a window.

Composition: The quote area is the middle of the frame, from 10% to 90% of the width and from 20% to 78% of the height. Keep this area the calmest and most even part of the paper, because a highlighted quote is set over it later.

Everything is in sharp focus from edge to edge. Natural photographic grain, true colours, no filter look.

The image contains no letters, words, numbers, logos, highlighter marks, lines, handwriting, stains, folds, hands or objects.

Avoid: yellow or sepia cast, heavy vignette, crumpled or burnt vintage paper, glossy surface, background blur, 3D render look, digital noise pattern, repeating texture.
```

**Gönderi** (1080 × 1350). Dosya: `alinti-gonderi.png`

```text
Image 1 is a style reference only. Match its paper, its light and its mood. Do not copy its words, its yellow highlight or any readable letter.

Generate a vertical 4:5 photograph.

A close-up of one page of a real printed book, seen from straight above. The page fills the whole frame from edge to edge; no page edge, binding, table or other object is visible. The page is blank on this side.

Paper: thick uncoated book stock in a warm grey-beige, about #CFC6B8, with a clearly visible fine grain and small irregular fibres. Very faint lines of print from the reverse side show through as soft, blurred horizontal grey bands at about 6% strength. They are never readable and read as texture, not as text.

Light: soft daylight from the upper left, falling slightly across the paper so that the grain casts tiny shadows. The page is brightest in the upper centre and gently darker toward the right and bottom edges, like a phone photo of a page beside a window.

Composition: The quote area is the middle of the frame, from 10% to 90% of the width and from 14% to 84% of the height. Keep this area the calmest and most even part of the paper, because a highlighted quote is set over it later.

Everything is in sharp focus from edge to edge. Natural photographic grain, true colours, no filter look.

The image contains no letters, words, numbers, logos, highlighter marks, lines, handwriting, stains, folds, hands or objects.

Avoid: yellow or sepia cast, heavy vignette, crumpled or burnt vintage paper, glossy surface, background blur, 3D render look, digital noise pattern, repeating texture.
```

**Bağlantı önizlemesi** (1200 × 630). Dosya: `alinti-onizleme.png`

```text
Image 1 is a style reference only. Match its paper, its light and its mood. Do not copy its words, its yellow highlight or any readable letter.

Generate a horizontal 16:9 photograph.

A close-up of one page of a real printed book, seen from straight above. The page fills the whole frame from edge to edge; no page edge, binding, table or other object is visible. The page is blank on this side.

Paper: thick uncoated book stock in a warm grey-beige, about #CFC6B8, with a clearly visible fine grain and small irregular fibres. Very faint lines of print from the reverse side show through as soft, blurred horizontal grey bands at about 6% strength. They are never readable and read as texture, not as text.

Light: soft daylight from the upper left, falling slightly across the paper so that the grain casts tiny shadows. The page is brightest in the upper centre and gently darker toward the right and bottom edges, like a phone photo of a page beside a window.

Composition: The quote area is the middle of the frame, from 8% to 92% of the width and from 16% to 82% of the height. Keep this area the calmest and most even part of the paper, because a highlighted quote is set over it later.

Everything is in sharp focus from edge to edge. Natural photographic grain, true colours, no filter look.

The image contains no letters, words, numbers, logos, highlighter marks, lines, handwriting, stains, folds, hands or objects.

Avoid: yellow or sepia cast, heavy vignette, crumpled or burnt vintage paper, glossy surface, background blur, 3D render look, digital noise pattern, repeating texture.
```

### 5.5 Alıntı (eski sahne, kullanılmıyor)

- **Paylaşım türü:** QUOTE
- **Nesne:** Bölümdeki açık kitabın karşı sayfası; sağ sayfa kadrajdan taşıyor
- **Neden bu nesne:** Alıntı kitabın içinden okunur, bu yüzden kitabın içinde kalır. Bölüm sağ sayfada başlar, alıntı sol sayfada durur; ikisi yan yana gelince tek kitap gibi görünür.
- **Turuncunun görevi:** Kenardaki kalem çizgisi: okurun işaretlediği satırlar. Ayrı ve saydam bir parça olarak üretilir, şablon onu metnin boyuna uzatır. Hazır tırnak işaretinin yerini tutar
- **Kural:** Gizli alıntı paylaşılamaz. Yeniden paylaşımda asıl alıntı kullanılır. Alıntı notu görsele girmez, görseldeki söz yazarındır.

| Veri | Not |
| --- | --- |
| Alıntı metni | Dört punto: 90, 200, 380 ve 480 karaktere kadar. Daha uzunu son tam kelimede … ile kesilir |
| Kitap adı | Tek satır |
| Yazar adı | fullName veya printedAuthor |
| Bölüm veya sayfa | chapterTitle, pageNumber; varsa |
| Alıntılayan | @kullanıcı adı, en küçük punto |

**Story / Durum** (9:16 üret, 1080 × 1920). Dosya: `alinti-story.png`

Yerleşim, soldan x ve üstten y, yüzde: Alıntı metni (x 19.5, y 20, en 55, boy 46); Kitap, yazar, bölüm, alıntılayan (x 19.5, y 71.5, en 59, boy 8).

```text
Image 1 is the approved chapter scene. Keep the same book, paper, surface, light and camera exactly. The view moves to the opposite page: the left page is now the full page, and the right page runs out of the frame. The orange tab is gone.

Generate a vertical 9:16 photograph.

One thick hardback book lying open and flat. The left page is fully visible and blank, the right page runs out of the frame on the right. The gutter between the pages falls into soft natural shadow and the page edges of the block show at the left as thin even layers. Nothing in the image is coloured.

Composition: The gutter runs vertically 16% in from the right edge of the frame. The left page fills the area from 8% of the frame width to the gutter and from 12% to 84% of the frame height. The top 12% and the bottom 16% of the frame are plain surface.

The surface is matte paperboard in #E7E0D0, filling the frame. The objects on it are #FBF8F2, their edges and folds #D9CFBB. The surface has the same tone in all four corners. The paper is real uncoated book stock: fine fibre visible up close, crisp cut edges, believable thickness, new and clean.

Shot straight down from a copy stand: the lens is exactly perpendicular to the surface, so every straight edge runs parallel to the frame and nothing converges. Neutral daylight, 5200K, from a window at the upper right. Each object casts one short, soft shadow toward the lower left. Everything from edge to edge is in sharp focus.

Every sheet, cover and card is completely blank, evenly lit and even in tone, because type is set over it later. The image contains no letters, numbers, logos, lines or marks other than those described.

Avoid: aged or stained paper, sepia or golden light, vignette, background blur, glow, gradients, extra props, hands.
```

**Gönderi** (4:5 üret, 1080 × 1350). Dosya: `alinti-gonderi.png`

Yerleşim, soldan x ve üstten y, yüzde: Alıntı metni (x 18.5, y 15, en 56, boy 56); Kitap, yazar, bölüm, alıntılayan (x 18.5, y 77.5, en 60, boy 10).

```text
Image 1 is the approved 9:16 version. Keep its objects, paper, light and colours exactly; only the canvas and the arrangement change.

Generate a vertical 4:5 photograph.

One thick hardback book lying open and flat. The left page is fully visible and blank, the right page runs out of the frame on the right. The gutter between the pages falls into soft natural shadow and the page edges of the block show at the left as thin even layers. Nothing in the image is coloured.

Composition: The gutter runs vertically 16% in from the right edge of the frame. The left page fills the area from 7% of the frame width to the gutter and from 7% to 93% of the frame height.

The surface is matte paperboard in #E7E0D0, filling the frame. The objects on it are #FBF8F2, their edges and folds #D9CFBB. The surface has the same tone in all four corners. The paper is real uncoated book stock: fine fibre visible up close, crisp cut edges, believable thickness, new and clean.

Shot straight down from a copy stand: the lens is exactly perpendicular to the surface, so every straight edge runs parallel to the frame and nothing converges. Neutral daylight, 5200K, from a window at the upper right. Each object casts one short, soft shadow toward the lower left. Everything from edge to edge is in sharp focus.

Every sheet, cover and card is completely blank, evenly lit and even in tone, because type is set over it later. The image contains no letters, numbers, logos, lines or marks other than those described.

Avoid: aged or stained paper, sepia or golden light, vignette, background blur, glow, gradients, extra props, hands.
```

**Bağlantı önizlemesi** (16:9 üret, 1200 × 630). Dosya: `alinti-onizleme.png`

Yerleşim, soldan x ve üstten y, yüzde: Alıntı metni (en çok 180 karakter) (x 15.5, y 20, en 48, boy 44); Kitap, yazar (x 15.5, y 72, en 48, boy 10).

```text
Image 1 is the approved 9:16 version. Keep its objects, paper, light and colours exactly; only the canvas and the arrangement change.

Generate a horizontal 16:9 photograph.

One thick hardback book lying open and flat. The left page is fully visible and blank, the right page runs out of the frame on the right. The gutter between the pages falls into soft natural shadow and the page edges of the block show at the left as thin even layers. Nothing in the image is coloured.

Composition: The gutter runs vertically 30% in from the right edge of the frame. The left page fills the area from 6% of the frame width to the gutter and runs out of the frame at the bottom. Its top edge is 9% down. Keep the top 6% and the bottom 6% of the frame free of anything important, because they are cropped.

The surface is matte paperboard in #E7E0D0, filling the frame. The objects on it are #FBF8F2, their edges and folds #D9CFBB. The surface has the same tone in all four corners. The paper is real uncoated book stock: fine fibre visible up close, crisp cut edges, believable thickness, new and clean.

Shot straight down from a copy stand: the lens is exactly perpendicular to the surface, so every straight edge runs parallel to the frame and nothing converges. Neutral daylight, 5200K, from a window at the upper right. Each object casts one short, soft shadow toward the lower left. Everything from edge to edge is in sharp focus.

Every sheet, cover and card is completely blank, evenly lit and even in tone, because type is set over it later. The image contains no letters, numbers, logos, lines or marks other than those described.

Avoid: aged or stained paper, sepia or golden light, vignette, background blur, glow, gradients, extra props, hands.
```

**Kalem çizgisi (saydam parça)** (9:16, Saydam PNG). Dosya: `kalem-cizgisi.png`

```text
Generate a vertical 9:16 image on a transparent background.

One single vertical line drawn by hand with a soft coloured pencil in #FF4A1C, the kind a reader draws beside a passage in the margin of a book. It runs from 5% to 95% of the frame height, centred, about 2% of the frame width thick. The pressure varies slightly, paper grain breaks the pigment in a few places, and both ends taper. It wavers by no more than its own thickness.

Isolated on a transparent background, no cast shadow, no paper, no other mark.
```

### 5.6 Alıntı (spoiler)

- **Paylaşım türü:** QUOTE, isSpoiler
- **Nesne:** Aynı kitabın aynı sayfası; alıntının olduğu yer kâğıt bantla kapalı
- **Neden bu nesne:** Bulanık yazı yerine kapatılmış sayfa: alıntı orada ama bandı açmayı okur seçiyor. Koyu zemin sistemde kapalı içerik demek.
- **Turuncunun görevi:** Bandı tutan kâğıt etiket: açılacak nokta
- **Kural:** Alıntı metni bu görsele hiçbir boyutta girmez. Bugünkü sunucu kuralıyla aynıdır.

| Veri | Not |
| --- | --- |
| Sabit metin | "Bu alıntı spoiler içeriyor"; bandın üstünde |
| Kitap adı | En çok 2 satır |
| Yazar adı | fullName veya printedAuthor |

**Story / Durum** (9:16 üret, 1080 × 1920). Dosya: `spoiler-story.png`

Yerleşim, soldan x ve üstten y, yüzde: Bu alıntı spoiler içeriyor (x 19.5, y 38, en 59, boy 13); Kitap adı, yazar (x 19.5, y 71.5, en 59, boy 8).

```text
Image 1 is the approved quote scene. Keep the same book, page, paper, light and camera exactly. Two things change: the surface under the book becomes dark, and a paper band covers the middle of the left page.

Generate a vertical 9:16 photograph.

One thick hardback book lying open and flat. The left page is fully visible and blank, the right page runs out of the frame on the right. The gutter between the pages falls into soft natural shadow and the page edges of the block show at the left as thin even layers. One wide, blank band of smooth paper in #E7E0D0 lies flat across the left page from its outer edge to the gutter, wraps around the outer edge, and casts a thin shadow along its lower edge. One small rectangular matte paper label in #FF4A1C bridges the upper edge of the band and the page and holds the band closed. The label is the only coloured element.

Composition: The gutter runs vertically 16% in from the right edge of the frame. The left page fills the area from 8% of the frame width to the gutter and from 12% to 84% of the frame height. The band covers the page from 30% to 58% of the frame height. The label sits on the band's upper edge, centred on the page. The top 12% and the bottom 16% of the frame are plain surface.

The surface is matte paperboard in #1F1B16, filling the frame. The objects on it are #FBF8F2, their edges and folds #D9CFBB. The surface has the same tone in all four corners. The #FF4A1C is a bright, flat, vivid red-orange. It stays matte and does not darken toward red or brown. The paper is real uncoated book stock: fine fibre visible up close, crisp cut edges, believable thickness, new and clean.

Shot straight down from a copy stand: the lens is exactly perpendicular to the surface, so every straight edge runs parallel to the frame and nothing converges. Neutral daylight, 5200K, from a window at the upper right. Each object casts one short, soft shadow toward the lower left. Everything from edge to edge is in sharp focus.

Every sheet, cover and card is completely blank, evenly lit and even in tone, because type is set over it later. The image contains no letters, numbers, logos, lines or marks other than those described.

Avoid: aged or stained paper, sepia or golden light, vignette, background blur, glow, gradients, extra props, hands.
```

**Gönderi** (4:5 üret, 1080 × 1350). Dosya: `spoiler-gonderi.png`

Yerleşim, soldan x ve üstten y, yüzde: Bu alıntı spoiler içeriyor (x 18.5, y 38, en 60, boy 16); Kitap adı, yazar (x 18.5, y 77.5, en 60, boy 10).

```text
Image 1 is the approved 9:16 version. Keep its objects, paper, light and colours exactly; only the canvas and the arrangement change.

Generate a vertical 4:5 photograph.

One thick hardback book lying open and flat. The left page is fully visible and blank, the right page runs out of the frame on the right. The gutter between the pages falls into soft natural shadow and the page edges of the block show at the left as thin even layers. One wide, blank band of smooth paper in #E7E0D0 lies flat across the left page from its outer edge to the gutter, wraps around the outer edge, and casts a thin shadow along its lower edge. One small rectangular matte paper label in #FF4A1C bridges the upper edge of the band and the page and holds the band closed. The label is the only coloured element.

Composition: The gutter runs vertically 16% in from the right edge of the frame. The left page fills the area from 7% of the frame width to the gutter and from 7% to 93% of the frame height. The band covers the page from 28% to 62% of the frame height. The label sits on the band's upper edge, centred on the page.

The surface is matte paperboard in #1F1B16, filling the frame. The objects on it are #FBF8F2, their edges and folds #D9CFBB. The surface has the same tone in all four corners. The #FF4A1C is a bright, flat, vivid red-orange. It stays matte and does not darken toward red or brown. The paper is real uncoated book stock: fine fibre visible up close, crisp cut edges, believable thickness, new and clean.

Shot straight down from a copy stand: the lens is exactly perpendicular to the surface, so every straight edge runs parallel to the frame and nothing converges. Neutral daylight, 5200K, from a window at the upper right. Each object casts one short, soft shadow toward the lower left. Everything from edge to edge is in sharp focus.

Every sheet, cover and card is completely blank, evenly lit and even in tone, because type is set over it later. The image contains no letters, numbers, logos, lines or marks other than those described.

Avoid: aged or stained paper, sepia or golden light, vignette, background blur, glow, gradients, extra props, hands.
```

**Bağlantı önizlemesi** (16:9 üret, 1200 × 630). Dosya: `spoiler-onizleme.png`

Yerleşim, soldan x ve üstten y, yüzde: Bu alıntı spoiler içeriyor (x 15.5, y 36, en 48, boy 22); Kitap adı, yazar (x 15.5, y 72, en 48, boy 10).

```text
Image 1 is the approved 9:16 version. Keep its objects, paper, light and colours exactly; only the canvas and the arrangement change.

Generate a horizontal 16:9 photograph.

One thick hardback book lying open and flat. The left page is fully visible and blank, the right page runs out of the frame on the right. The gutter between the pages falls into soft natural shadow and the page edges of the block show at the left as thin even layers. One wide, blank band of smooth paper in #E7E0D0 lies flat across the left page from its outer edge to the gutter, wraps around the outer edge, and casts a thin shadow along its lower edge. One small rectangular matte paper label in #FF4A1C bridges the upper edge of the band and the page and holds the band closed. The label is the only coloured element.

Composition: The gutter runs vertically 30% in from the right edge of the frame. The left page fills the area from 6% of the frame width to the gutter and runs out of the frame at the bottom. Its top edge is 9% down. The band covers the page from 26% to 64% of the frame height. The label sits on the band's upper edge, centred on the page. Keep the top 6% and the bottom 6% of the frame free of anything important, because they are cropped.

The surface is matte paperboard in #1F1B16, filling the frame. The objects on it are #FBF8F2, their edges and folds #D9CFBB. The surface has the same tone in all four corners. The #FF4A1C is a bright, flat, vivid red-orange. It stays matte and does not darken toward red or brown. The paper is real uncoated book stock: fine fibre visible up close, crisp cut edges, believable thickness, new and clean.

Shot straight down from a copy stand: the lens is exactly perpendicular to the surface, so every straight edge runs parallel to the frame and nothing converges. Neutral daylight, 5200K, from a window at the upper right. Each object casts one short, soft shadow toward the lower left. Everything from edge to edge is in sharp focus.

Every sheet, cover and card is completely blank, evenly lit and even in tone, because type is set over it later. The image contains no letters, numbers, logos, lines or marks other than those described.

Avoid: aged or stained paper, sepia or golden light, vignette, background blur, glow, gradients, extra props, hands.
```

### 5.7 Profil

- **Paylaşım türü:** PROFILE, herkese açık
- **Nesne:** Fotoğraf çerçeveli kütüphane okuyucu kartı
- **Neden bu nesne:** Sitedeki profil zaten okuyucu kartı olarak tasarlanmış. Paylaşılan görsel aynı kartın elden ele verilen hali.
- **Turuncunun görevi:** Fotoğraf çerçevesi: önce yüze, sonra isme bakılır
- **Kural:** Takipçi sayısı, takip sayısı ve aktiflik puanı yazılmaz: takip listesi gizli olabilir, sayılar da eskir. E-posta hiçbir zaman yazılmaz.

| Veri | Not |
| --- | --- |
| Profil fotoğrafı | Yoksa adın baş harfleri |
| Ad soyad | En çok 2 satır |
| Kullanıcı adı | @kullanıcı |
| Doğrulanmış işareti | isVerified ise |
| Hakkında | En çok 160 karakter |

**Story / Durum** (9:16 üret, 1080 × 1920). Dosya: `profil-story.png`

Yerleşim, soldan x ve üstten y, yüzde: Fotoğraf (x 18, y 22, en 40, boy 22.5); Ad soyad (x 18, y 49, en 64, boy 8); @kullanıcı (x 18, y 58, en 64, boy 3.5); Hakkında (x 18, y 64, en 64, boy 10).

```text
Generate a vertical 9:16 photograph.

One blank library reader's card of heavy uncoated card stock with square corners. A square photo window is marked on it by a thin outline printed in #FF4A1C, and the inside of the outline is blank. The outline is the only coloured element.

Composition: The card is upright, 78% of the frame wide and 64% of the frame high, centred, its top edge 15% down. The square photo window is 40% of the frame wide and sits in the upper left of the card, 7% of the frame width in from the card's left edge. The lower half of the card is empty. The top 12% and the bottom 16% of the frame are plain surface.

The surface is matte paperboard in #E7E0D0, filling the frame. The objects on it are #FBF8F2, their edges and folds #D9CFBB. The surface has the same tone in all four corners. The #FF4A1C is a bright, flat, vivid red-orange. It stays matte and does not darken toward red or brown. The paper is real uncoated book stock: fine fibre visible up close, crisp cut edges, believable thickness, new and clean.

Shot straight down from a copy stand: the lens is exactly perpendicular to the surface, so every straight edge runs parallel to the frame and nothing converges. Neutral daylight, 5200K, from a window at the upper right. Each object casts one short, soft shadow toward the lower left. Everything from edge to edge is in sharp focus.

Every sheet, cover and card is completely blank, evenly lit and even in tone, because type is set over it later. The image contains no letters, numbers, logos, lines or marks other than those described.

Avoid: aged or stained paper, sepia or golden light, vignette, background blur, glow, gradients, extra props, hands.
```

**Gönderi** (4:5 üret, 1080 × 1350). Dosya: `profil-gonderi.png`

Yerleşim, soldan x ve üstten y, yüzde: Fotoğraf (x 17, y 18, en 36, boy 28.8); Ad soyad (x 17, y 52, en 66, boy 10); @kullanıcı (x 17, y 63, en 66, boy 4.5); Hakkında (x 17, y 70, en 66, boy 14).

```text
Image 1 is the approved 9:16 version. Keep its objects, paper, light and colours exactly; only the canvas and the arrangement change.

Generate a vertical 4:5 photograph.

One blank library reader's card of heavy uncoated card stock with square corners. A square photo window is marked on it by a thin outline printed in #FF4A1C, and the inside of the outline is blank. The outline is the only coloured element.

Composition: The card is upright, 80% of the frame wide and 84% of the frame high, centred. The square photo window is 36% of the frame wide and sits in the upper left of the card, 7% of the frame width in from the card's left edge. The lower half of the card is empty.

The surface is matte paperboard in #E7E0D0, filling the frame. The objects on it are #FBF8F2, their edges and folds #D9CFBB. The surface has the same tone in all four corners. The #FF4A1C is a bright, flat, vivid red-orange. It stays matte and does not darken toward red or brown. The paper is real uncoated book stock: fine fibre visible up close, crisp cut edges, believable thickness, new and clean.

Shot straight down from a copy stand: the lens is exactly perpendicular to the surface, so every straight edge runs parallel to the frame and nothing converges. Neutral daylight, 5200K, from a window at the upper right. Each object casts one short, soft shadow toward the lower left. Everything from edge to edge is in sharp focus.

Every sheet, cover and card is completely blank, evenly lit and even in tone, because type is set over it later. The image contains no letters, numbers, logos, lines or marks other than those described.

Avoid: aged or stained paper, sepia or golden light, vignette, background blur, glow, gradients, extra props, hands.
```

**Bağlantı önizlemesi** (16:9 üret, 1200 × 630). Dosya: `profil-onizleme.png`

Yerleşim, soldan x ve üstten y, yüzde: Fotoğraf (x 13, y 25, en 28, boy 49.8); Ad soyad (x 46, y 28, en 41, boy 18); @kullanıcı (x 46, y 49, en 41, boy 7); Hakkında (x 46, y 60, en 41, boy 16).

```text
Image 1 is the approved 9:16 version. Keep its objects, paper, light and colours exactly; only the canvas and the arrangement change.

Generate a horizontal 16:9 photograph.

One blank library reader's card of heavy uncoated card stock with square corners. A square photo window is marked on it by a thin outline printed in #FF4A1C, and the inside of the outline is blank. The outline is the only coloured element.

Composition: The card lies horizontally, 84% of the frame wide and 76% of the frame high, centred. The square photo window is 28% of the frame wide, vertically centred on the card, 5% of the frame width in from the card's left edge. The area to the right of the window is empty. Keep the top 6% and the bottom 6% of the frame free of anything important, because they are cropped.

The surface is matte paperboard in #E7E0D0, filling the frame. The objects on it are #FBF8F2, their edges and folds #D9CFBB. The surface has the same tone in all four corners. The #FF4A1C is a bright, flat, vivid red-orange. It stays matte and does not darken toward red or brown. The paper is real uncoated book stock: fine fibre visible up close, crisp cut edges, believable thickness, new and clean.

Shot straight down from a copy stand: the lens is exactly perpendicular to the surface, so every straight edge runs parallel to the frame and nothing converges. Neutral daylight, 5200K, from a window at the upper right. Each object casts one short, soft shadow toward the lower left. Everything from edge to edge is in sharp focus.

Every sheet, cover and card is completely blank, evenly lit and even in tone, because type is set over it later. The image contains no letters, numbers, logos, lines or marks other than those described.

Avoid: aged or stained paper, sepia or golden light, vignette, background blur, glow, gradients, extra props, hands.
```

### 5.8 Profil (gizli)

- **Paylaşım türü:** PROFILE, gizli
- **Nesne:** Kitap cebinde duran okuyucu kartı; yalnız üst kenarı görünüyor
- **Neden bu nesne:** Kart orada ama içindekini sahibi çıkarır. Gizlilik kilit simgesi olmadan anlatılıyor.
- **Turuncunun görevi:** Kartın görünen üst kenarı: cepte bir kart olduğunu gösterir
- **Kural:** Ad, kullanıcı adı, fotoğraf ve hakkında yazısı yazılmaz. Bugünkü sunucu kuralıyla aynıdır.

| Veri | Not |
| --- | --- |
| Sabit metin | "Betik profili" |
| Logo ve adres | Betik |

**Story / Durum** (9:16 üret, 1080 × 1920). Dosya: `gizli-profil-story.png`

Yerleşim, soldan x ve üstten y, yüzde: Betik profili (x 19, y 44, en 62, boy 8).

```text
Generate a vertical 9:16 photograph.

One library book pocket made of folded and glued uncoated paper, blank, with a straight horizontal opening at the top. A reader's card is pushed deep into the pocket so that only a narrow strip along its top edge shows above the opening. That strip is printed solid #FF4A1C and is the only coloured element.

Composition: The pocket is upright, 78% of the frame wide and 52% of the frame high, centred, its opening 24% down. The orange strip shows 3% of the frame height above the opening. The pocket front is one large blank area. The top 12% and the bottom 16% of the frame are plain surface.

The surface is matte paperboard in #1F1B16, filling the frame. The objects on it are #FBF8F2, their edges and folds #D9CFBB. The surface has the same tone in all four corners. The #FF4A1C is a bright, flat, vivid red-orange. It stays matte and does not darken toward red or brown. The paper is real uncoated book stock: fine fibre visible up close, crisp cut edges, believable thickness, new and clean.

Shot straight down from a copy stand: the lens is exactly perpendicular to the surface, so every straight edge runs parallel to the frame and nothing converges. Neutral daylight, 5200K, from a window at the upper right. Each object casts one short, soft shadow toward the lower left. Everything from edge to edge is in sharp focus.

Every sheet, cover and card is completely blank, evenly lit and even in tone, because type is set over it later. The image contains no letters, numbers, logos, lines or marks other than those described.

Avoid: aged or stained paper, sepia or golden light, vignette, background blur, glow, gradients, extra props, hands.
```

**Gönderi** (4:5 üret, 1080 × 1350). Dosya: `gizli-profil-gonderi.png`

Yerleşim, soldan x ve üstten y, yüzde: Betik profili (x 18, y 42, en 64, boy 11).

```text
Image 1 is the approved 9:16 version. Keep its objects, paper, light and colours exactly; only the canvas and the arrangement change.

Generate a vertical 4:5 photograph.

One library book pocket made of folded and glued uncoated paper, blank, with a straight horizontal opening at the top. A reader's card is pushed deep into the pocket so that only a narrow strip along its top edge shows above the opening. That strip is printed solid #FF4A1C and is the only coloured element.

Composition: The pocket is upright, 80% of the frame wide and 74% of the frame high, centred, its opening 14% down. The orange strip shows 4% of the frame height above the opening. The pocket front is one large blank area.

The surface is matte paperboard in #1F1B16, filling the frame. The objects on it are #FBF8F2, their edges and folds #D9CFBB. The surface has the same tone in all four corners. The #FF4A1C is a bright, flat, vivid red-orange. It stays matte and does not darken toward red or brown. The paper is real uncoated book stock: fine fibre visible up close, crisp cut edges, believable thickness, new and clean.

Shot straight down from a copy stand: the lens is exactly perpendicular to the surface, so every straight edge runs parallel to the frame and nothing converges. Neutral daylight, 5200K, from a window at the upper right. Each object casts one short, soft shadow toward the lower left. Everything from edge to edge is in sharp focus.

Every sheet, cover and card is completely blank, evenly lit and even in tone, because type is set over it later. The image contains no letters, numbers, logos, lines or marks other than those described.

Avoid: aged or stained paper, sepia or golden light, vignette, background blur, glow, gradients, extra props, hands.
```

**Bağlantı önizlemesi** (16:9 üret, 1200 × 630). Dosya: `gizli-profil-onizleme.png`

Yerleşim, soldan x ve üstten y, yüzde: Betik profili (x 17, y 44, en 66, boy 17).

```text
Image 1 is the approved 9:16 version. Keep its objects, paper, light and colours exactly; only the canvas and the arrangement change.

Generate a horizontal 16:9 photograph.

One library book pocket made of folded and glued uncoated paper, blank, with a straight horizontal opening at the top. A reader's card is pushed deep into the pocket so that only a narrow strip along its top edge shows above the opening. That strip is printed solid #FF4A1C and is the only coloured element.

Composition: The pocket lies horizontally, 84% of the frame wide and 68% of the frame high, centred horizontally, its opening 20% down. The orange strip shows 6% of the frame height above the opening. The pocket front is one large blank area. Keep the top 6% and the bottom 6% of the frame free of anything important, because they are cropped.

The surface is matte paperboard in #1F1B16, filling the frame. The objects on it are #FBF8F2, their edges and folds #D9CFBB. The surface has the same tone in all four corners. The #FF4A1C is a bright, flat, vivid red-orange. It stays matte and does not darken toward red or brown. The paper is real uncoated book stock: fine fibre visible up close, crisp cut edges, believable thickness, new and clean.

Shot straight down from a copy stand: the lens is exactly perpendicular to the surface, so every straight edge runs parallel to the frame and nothing converges. Neutral daylight, 5200K, from a window at the upper right. Each object casts one short, soft shadow toward the lower left. Everything from edge to edge is in sharp focus.

Every sheet, cover and card is completely blank, evenly lit and even in tone, because type is set over it later. The image contains no letters, numbers, logos, lines or marks other than those described.

Avoid: aged or stained paper, sepia or golden light, vignette, background blur, glow, gradients, extra props, hands.
```

### 5.9 Oda

- **Paylaşım türü:** SESSION, herkese açık ve etkin
- **Nesne:** Aynı kitaptan çıkan beş farklı ayraç
- **Neden bu nesne:** Bir kitapta beş ayraç, aynı konuda buluşan beş kişi demek. İnsan figürü ve konuşma balonu gerekmiyor.
- **Turuncunun görevi:** En uzun ayraç: davet edilen kişinin yeri
- **Kural:** Yalnızca herkese açık ve etkin oda paylaşılır. Katılımcı sayısı eskidiği için, erişim kodu gizli olduğu için yazılmaz.

| Veri | Not |
| --- | --- |
| Oda adı | En çok 3 satır (150 karakter) |
| Açıklama | En çok 140 karakter |
| Açan kişi | fullName |
| Etiketler | İlk 3 |
| Oda kapağı | Kullanıcı yüklediyse kitabın yüzüne yerleşir |

**Story / Durum** (9:16 üret, 1080 × 1920). Dosya: `oda-story.png`

Yerleşim, soldan x ve üstten y, yüzde: Oda adı (x 19, y 42, en 62, boy 14); Açıklama (x 19, y 59, en 62, boy 10); Açan kişi, etiketler (x 19, y 74, en 62, boy 5).

```text
Generate a vertical 9:16 photograph.

One thick closed book with a blank cover, lying face up. Five flat paper bookmark strips of different lengths and slightly different widths stick out of its top edge, unevenly spaced. Four strips are plain paper in #FBF8F2 and #D9CFBB. The longest strip is matte #FF4A1C and is the only coloured element.

Composition: The book's left edge is 11% in and it is 78% of the frame wide. Its top edge is 34% down and its bottom edge 84% down. The strips rise into the space above the book; the orange one, second from the right, reaches 14% down from the top of the frame, the others end lower at varied heights. The top 12% and the bottom 16% of the frame are plain surface.

The surface is matte paperboard in #E7E0D0, filling the frame. The objects on it are #FBF8F2, their edges and folds #D9CFBB. The surface has the same tone in all four corners. The #FF4A1C is a bright, flat, vivid red-orange. It stays matte and does not darken toward red or brown. The paper is real uncoated book stock: fine fibre visible up close, crisp cut edges, believable thickness, new and clean.

Shot straight down from a copy stand: the lens is exactly perpendicular to the surface, so every straight edge runs parallel to the frame and nothing converges. Neutral daylight, 5200K, from a window at the upper right. Each object casts one short, soft shadow toward the lower left. Everything from edge to edge is in sharp focus.

Every sheet, cover and card is completely blank, evenly lit and even in tone, because type is set over it later. The image contains no letters, numbers, logos, lines or marks other than those described.

Avoid: aged or stained paper, sepia or golden light, vignette, background blur, glow, gradients, extra props, hands.
```

**Gönderi** (4:5 üret, 1080 × 1350). Dosya: `oda-gonderi.png`

Yerleşim, soldan x ve üstten y, yüzde: Oda adı (x 18, y 38, en 64, boy 18); Açıklama (x 18, y 60, en 64, boy 13); Açan kişi, etiketler (x 18, y 79, en 64, boy 6).

```text
Image 1 is the approved 9:16 version. Keep its objects, paper, light and colours exactly; only the canvas and the arrangement change.

Generate a vertical 4:5 photograph.

One thick closed book with a blank cover, lying face up. Five flat paper bookmark strips of different lengths and slightly different widths stick out of its top edge, unevenly spaced. Four strips are plain paper in #FBF8F2 and #D9CFBB. The longest strip is matte #FF4A1C and is the only coloured element.

Composition: The book's left edge is 10% in and it is 80% of the frame wide. Its top edge is 28% down and it runs out of the frame at the bottom. The strips rise into the space above the book; the orange one, second from the right, reaches 7% down from the top of the frame, the others end lower at varied heights.

The surface is matte paperboard in #E7E0D0, filling the frame. The objects on it are #FBF8F2, their edges and folds #D9CFBB. The surface has the same tone in all four corners. The #FF4A1C is a bright, flat, vivid red-orange. It stays matte and does not darken toward red or brown. The paper is real uncoated book stock: fine fibre visible up close, crisp cut edges, believable thickness, new and clean.

Shot straight down from a copy stand: the lens is exactly perpendicular to the surface, so every straight edge runs parallel to the frame and nothing converges. Neutral daylight, 5200K, from a window at the upper right. Each object casts one short, soft shadow toward the lower left. Everything from edge to edge is in sharp focus.

Every sheet, cover and card is completely blank, evenly lit and even in tone, because type is set over it later. The image contains no letters, numbers, logos, lines or marks other than those described.

Avoid: aged or stained paper, sepia or golden light, vignette, background blur, glow, gradients, extra props, hands.
```

**Bağlantı önizlemesi** (16:9 üret, 1200 × 630). Dosya: `oda-onizleme.png`

Yerleşim, soldan x ve üstten y, yüzde: Oda adı (x 7, y 24, en 60, boy 24); Açıklama (x 7, y 53, en 60, boy 14); Açan kişi, etiketler (x 7, y 73, en 60, boy 8).

```text
Image 1 is the approved 9:16 version. Keep its objects, paper, light and colours exactly; only the canvas and the arrangement change.

Generate a horizontal 16:9 photograph.

One thick closed book with a blank cover, lying face up. Five flat paper bookmark strips of different lengths and slightly different widths stick out of its top edge, unevenly spaced. Four strips are plain paper in #FBF8F2 and #D9CFBB. The longest strip is matte #FF4A1C and is the only coloured element.

Composition: The book is turned so that the strips come out of its right edge. The book fills the left part: its left edge runs out of the frame, its right edge is 74% of the way across, its top edge 10% and its bottom edge 90% down. The strips point right into the empty surface; the orange one, second from the top, reaches 94% of the frame width, the others end earlier at varied lengths. Keep the top 6% and the bottom 6% of the frame free of anything important, because they are cropped.

The surface is matte paperboard in #E7E0D0, filling the frame. The objects on it are #FBF8F2, their edges and folds #D9CFBB. The surface has the same tone in all four corners. The #FF4A1C is a bright, flat, vivid red-orange. It stays matte and does not darken toward red or brown. The paper is real uncoated book stock: fine fibre visible up close, crisp cut edges, believable thickness, new and clean.

Shot straight down from a copy stand: the lens is exactly perpendicular to the surface, so every straight edge runs parallel to the frame and nothing converges. Neutral daylight, 5200K, from a window at the upper right. Each object casts one short, soft shadow toward the lower left. Everything from edge to edge is in sharp focus.

Every sheet, cover and card is completely blank, evenly lit and even in tone, because type is set over it later. The image contains no letters, numbers, logos, lines or marks other than those described.

Avoid: aged or stained paper, sepia or golden light, vignette, background blur, glow, gradients, extra props, hands.
```

### 5.10 Betik (ortak yedek)

- **Paylaşım türü:** default.jpg ve genel site bağlantısı
- **Nesne:** Müsvedde destesi ve ondan ciltlenmiş kitap, aynı ölçüde
- **Neden bu nesne:** Betik'in yaptığı iş tek karede: metin kitaba dönüşüyor. İki nesnenin ölçüsü aynı, çünkü içerik aynı.
- **Turuncunun görevi:** Zeminin tamamı. Yalnızca Betik kendi adına konuşurken kullanılır. Dikkat noktası koyu ciltleme ipi olur
- **Kural:** Kişiye veya kitaba özel veri taşımaz. Diğer görseller yüklenemediğinde de bu çıkar.

| Veri | Not |
| --- | --- |
| Logo | Kitap kapağının üstüne |
| Tek cümle | "Yaz, yayınla, okurla buluş" (sitedeki mevcut başlık) |
| Site adresi | Yayındaki alan adı |

**Story / Durum** (9:16 üret, 1080 × 1920). Dosya: `betik-story.png`

Yerleşim, soldan x ve üstten y, yüzde: Logo (x 11, y 46, en 32, boy 27); Tek cümle, adres (x 11, y 76, en 78, boy 8).

```text
Generate a vertical 9:16 photograph.

Two objects of exactly the same outer size, aligned on one axis: a neat stack of about sixty loose blank manuscript sheets, a few sheets shifted by 2 mm, and a finished paperback book with a blank cover. One waxed bookbinding thread in #1F1B16 runs in a straight line from the stack to the spine of the book and joins them. The thread is the only dark element.

Composition: The stack is above and the book below, both 32% of the frame wide with their left edges 11% in. The stack spans 13% to 40% of the frame height, the book 46% to 73%. The thread runs vertically between them, near their left edges. The right side and the bottom quarter of the frame are empty surface. The top 12% and the bottom 16% of the frame are plain surface.

The surface is matte paperboard in solid #FF4A1C, filling the frame. The objects on it are #FBF8F2, their edges and folds #D9CFBB. The surface has the same tone in all four corners. The #FF4A1C is a bright, flat, vivid red-orange. It stays matte and does not darken toward red or brown. The paper is real uncoated book stock: fine fibre visible up close, crisp cut edges, believable thickness, new and clean.

Shot straight down from a copy stand: the lens is exactly perpendicular to the surface, so every straight edge runs parallel to the frame and nothing converges. Neutral daylight, 5200K, from a window at the upper right. Each object casts one short, soft shadow toward the lower left. Everything from edge to edge is in sharp focus.

Every sheet, cover and card is completely blank, evenly lit and even in tone, because type is set over it later. The image contains no letters, numbers, logos, lines or marks other than those described.

Avoid: aged or stained paper, sepia or golden light, vignette, background blur, glow, gradients, extra props, hands.
```

**Gönderi** (4:5 üret, 1080 × 1350). Dosya: `betik-gonderi.png`

Yerleşim, soldan x ve üstten y, yüzde: Logo (x 54, y 12, en 38, boy 46); Tek cümle, adres (x 8, y 70, en 84, boy 14).

```text
Image 1 is the approved 9:16 version. Keep its objects, paper, light and colours exactly; only the canvas and the arrangement change.

Generate a vertical 4:5 photograph.

Two objects of exactly the same outer size, aligned on one axis: a neat stack of about sixty loose blank manuscript sheets, a few sheets shifted by 2 mm, and a finished paperback book with a blank cover. One waxed bookbinding thread in #1F1B16 runs in a straight line from the stack to the spine of the book and joins them. The thread is the only dark element.

Composition: The stack is at the left and the book at the right, each 38% of the frame wide and 46% of the frame high, with 8% margins left and right, their top edges 12% down. The thread runs horizontally between them at half their height. The lower 35% of the frame is empty surface.

The surface is matte paperboard in solid #FF4A1C, filling the frame. The objects on it are #FBF8F2, their edges and folds #D9CFBB. The surface has the same tone in all four corners. The #FF4A1C is a bright, flat, vivid red-orange. It stays matte and does not darken toward red or brown. The paper is real uncoated book stock: fine fibre visible up close, crisp cut edges, believable thickness, new and clean.

Shot straight down from a copy stand: the lens is exactly perpendicular to the surface, so every straight edge runs parallel to the frame and nothing converges. Neutral daylight, 5200K, from a window at the upper right. Each object casts one short, soft shadow toward the lower left. Everything from edge to edge is in sharp focus.

Every sheet, cover and card is completely blank, evenly lit and even in tone, because type is set over it later. The image contains no letters, numbers, logos, lines or marks other than those described.

Avoid: aged or stained paper, sepia or golden light, vignette, background blur, glow, gradients, extra props, hands.
```

**Bağlantı önizlemesi** (16:9 üret, 1200 × 630). Dosya: `betik-onizleme.png`

Yerleşim, soldan x ve üstten y, yüzde: Logo (x 34, y 21, en 22, boy 58); Tek cümle, adres (x 62, y 38, en 32, boy 24).

```text
Image 1 is the approved 9:16 version. Keep its objects, paper, light and colours exactly; only the canvas and the arrangement change.

Generate a horizontal 16:9 photograph.

Two objects of exactly the same outer size, aligned on one axis: a neat stack of about sixty loose blank manuscript sheets, a few sheets shifted by 2 mm, and a finished paperback book with a blank cover. One waxed bookbinding thread in #1F1B16 runs in a straight line from the stack to the spine of the book and joins them. The thread is the only dark element.

Composition: The stack is at the left and the book next to it, each 22% of the frame wide and 58% of the frame high, vertically centred. The stack starts 6% in from the left, the book 34% in. The thread runs horizontally between them at half their height. The right 40% of the frame is empty surface. Keep the top 6% and the bottom 6% of the frame free of anything important, because they are cropped.

The surface is matte paperboard in solid #FF4A1C, filling the frame. The objects on it are #FBF8F2, their edges and folds #D9CFBB. The surface has the same tone in all four corners. The #FF4A1C is a bright, flat, vivid red-orange. It stays matte and does not darken toward red or brown. The paper is real uncoated book stock: fine fibre visible up close, crisp cut edges, believable thickness, new and clean.

Shot straight down from a copy stand: the lens is exactly perpendicular to the surface, so every straight edge runs parallel to the frame and nothing converges. Neutral daylight, 5200K, from a window at the upper right. Each object casts one short, soft shadow toward the lower left. Everything from edge to edge is in sharp focus.

Every sheet, cover and card is completely blank, evenly lit and even in tone, because type is set over it later. The image contains no letters, numbers, logos, lines or marks other than those described.

Avoid: aged or stained paper, sepia or golden light, vignette, background blur, glow, gradients, extra props, hands.
```

## 6. Kabul kontrolü

- Boş alanlarda harf, rakam veya çizgi yok.
- Kâğıt ve kapak kenarları kadraja paralel; şablon kapağı ve metni düz basacak.
- Tek bir turuncu öğe var ve tarif edilen işi yapıyor.
- Bütün gölgeler sol alta düşüyor.
- Sayfa, cilt ve raf gerçekte olabilecek biçimde; iç içe geçen kenar yok.
- Kâğıt temiz: leke, yanık kenar, altın ışık yok.
- Görsel 100 piksele küçültülünce nesne hâlâ tanınıyor.

## 7. Düzeltme cümleleri

Yazı veya logo çıktıysa:

```text
Remove all lettering and marks from the paper surfaces. Keep everything else identical. Change nothing else.
```

Açı eğikse:

```text
Correct the view to a true overhead shot: every sheet edge exactly parallel to the frame, no perspective. Keep the objects, light and colours identical.
```

Renk sarıya kaydıysa:

```text
Neutralise the white balance to 5200K daylight. The surface must be #E7E0D0 and the paper #FBF8F2. Keep the composition identical.
```

Turuncu koyu kırmızıya veya kahverengiye kaydıysa:

```text
Recolour only the orange element to exactly #FF4A1C, a bright vivid red-orange, matte and flat. Keep its shape, size and position. Keep everything else identical. Change nothing else.
```

Fazladan nesne eklendiyse:

```text
Remove every object except the ones I described. Fill the area with the same plain surface. Keep everything else identical.
```
