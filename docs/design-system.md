# Tasarım sistemi: kâğıt ve mürekkep

Web istemcisinin görsel dili (`Client/src/index.css`). Kaynak: Lovable tasarımı (`4d863ce`), yalnızca görsel referans olarak alındı; kod kopyalanmadı ve iş mantığı değişmedi. Faz faz uygulanan commit'ler `Lovable-Source:` satırı taşır.

## Kimlik
Vurgu `#FF4A1C`, kâğıt ve mürekkep, daktilo tipografisi, açık kitap yerleşimi, kütüphane kataloğu, okuyucu kartı, damgalar ve ataşlar. Yeni bir ekran tasarlarken yeni bileşen icat etmeyin; aşağıdaki token ve yardımcı sınıfları kullanın.

## Tokenlar
| Grup | Tokenlar | Not |
|---|---|---|
| Vurgu | `--accent`, `--accent-hover`, `--accent-strong`, `--accent-soft`, `--accent-ring` | Metin için `--accent-strong`; `--accent` yalnızca dolgu, kenar ve damga. |
| Kâğıt | `--paper`, `--paper-raised`, `--paper-deep`, `--paper-inset`, `--paper-edge` | Sayfa, kart, gömme alan, kuyu, kenar. |
| Mürekkep | `--ink`, `--ink-soft`, `--ink-muted` | İkincil metin `--ink-muted` (kâğıtta 6.4:1). |
| Dekoratif | `--ink-faint`, `--rule`, `--rule-strong`, `--ruled-line`, `--margin-line` | `--ink-faint` **asla metin için kullanılmaz**. |
| Durum | `--success`, `--warning`, `--danger`, `--info` (+ `-soft`) | |
| Yazı tipi | `--font-display` (Special Elite), `--font-body` (Courier Prime), `--font-ui` (IBM Plex Mono), `--font-reader` | Okuyucu varsayılanı Literata; Courier Prime seçilebilir (`app_reading_font`). |
| Yüzey | `--radius-sm..xl`, `--shadow-sm..xl`, `--shadow-paper`, `--shadow-inset`, `--grain`, `--field-lines` | |

Eski adlar (`--wine`, `--ember`, `--on-wine-*`, `--paper-light`, `--ink-strong` vb.) yeni tokenlara takma addır; yeni kodda yeni adları kullanın.

Renk kuralı: bileşen CSS'inde sabit renk yazmayın. Saydamlık için `color-mix(in srgb, var(--ink) 12%, transparent)`; koyu zeminde açık için `var(--paper)` ile. `npm run lint:colors` sabit renk sayısının artmasını engeller; sayı düştüğünde `node scripts/checkCssColors.cjs --update` ile taban düşürülür.

## Yardımcı sınıflar (`index.css`)
`.stamp` damga · `.type-label` küçük etiket · `.type-caret` daktilo imleci · `.ruled-paper` çizgili kâğıt · `.cta` ofset gölgeli çağrı düğmesi · `.open-book-shell` açık kitap yerleşimi (iki sayfa, ortada cilt gölgesi). Kullanılmayan varyantlar (`.cta--accent`, `.ruled-paper--no-margin`, `.type-display/-highlight/-strike/-underline`) sistem sözlüğünün parçası olarak bırakıldı.

## Paket, defter, oda ve yayınevi sayfaları
- **Turuncu yaklaşık onda birdir:** zemin kâğıt, yazı mürekkep; turuncu sayfanın ana sayısında, seçili sekmede, ana düğmede ve bölüm başlığındaki küçük ayraçta (logodaki ayraç) durur.
- **Bir ekranda bir manşet:** karnede okuma süresi, yazarın Yayınevi sekmesinde "Basılmasını istiyorum" sayısı dolu turuncu kutudadır, kalan sayılar sade kutudadır.
- **Durum, düğmeye benzemez:** "Yazımı tamamlandı", "Yanıtlandı" gibi durumlar `--accent-soft` zeminli ve çerçevesizdir; döndürülmez.
- **Yan yana kartlarda düğmeler aynı çizgide biter:** ek bağlantılar düğmenin üstüne yazılır.
- Renk tek başına anlam taşımaz: paket çerçevesinin adı ipucu ve ekran okuyucu metninde de yazar.

## Kurallar
- **Dekoratif metin gerçek `aria-hidden` öğedir**, CSS `content` değil (damgalar, running head, folio, ataş).
- **Döndürme yalnızca dekoratif katmanlarda**; girdi, etiket ve düğmeler düz kalır. 640px altında döndürme sıfırlanır. Kart eğimi için `--tilt` özel özelliği kullanılır; hover dönüşümü ayrıdır.
- **Hareket:** global `prefers-reduced-motion` koruması `index.css` sonundadır; yeni animasyonlar buna güvenir. Hover kaymaları `(hover: hover) and (pointer: fine)` altında.
- **Taşma:** her sayfa 1440/768/390/360'ta `scrollWidth <= innerWidth` olmalı. Sonsuz kaydırmalı listelerde CSS `columns` yerine `grid` (`auto-fill, minmax(min(100%, Nrem), 1fr)`).
- **Finansman ekranları:** yalnızca sunum katmanı (makbuz/defter dili, damga rozetleri, tabular tutarlar); SANDBOX/TEST şeridi her ekranda tam metinle görünür. Ödeme akışına dokunan her değişiklik `odeme-degisiklik-kontrolu` kontrolünden geçer.

## Profil sayfası
Solda sabit **okuyucu kartı** (kimlik, üç sayı: kitap / takipçi / takip, eylemler), sağda sekmeli içerik (`Client/src/pages/UserProfilePage`). Kart masaüstünde yapışkandır, 1000px altında içeriğin üstüne yatay oturur. Sekmeler: **Eserler** (yayınlananlar / taslaklar), **Kitaplık** (dijital / basılı / takip edilenler), **Alıntılar**; profil sahibine ayrıca **Aktiflik** ve **Ayarlar**. Etkin sekme `?sekme=` ile adreste durur. E-posta, çıkış ve destek geçmişi yalnızca sahibin kartında görünür. Kartta `profile-header-card` sınıfı korunur: kişisel tilkiler (`FoxDecorations`) bu sınıfa bakar.

## Fontlar
Hepsi `@fontsource` ile uygulamayla birlikte sunulur (`font-display: swap`; latin + latin-ext Türkçe karakterleri kapsar): Special Elite (Apache-2.0), Courier Prime, IBM Plex Mono, Literata (OFL-1.1). Cutive Mono, `lang="tr"` altında i/İ ve ş çizimi yüzünden elendi.

## Bilinen açıklar
- Sabit renk kalanları: `lint:colors` tabanına bakın (UserSettings, QuotePopup, Book3D vb.).
- `Client/public/fonts/` altındaki eski TTF'ler (ör. Arial, Calibri, kişisel kullanım fontları) lisans açısından ayrıca temizlenmeli.
- Flutter teması (`Client/mobile`) bu sistemle henüz eşlenmedi; ayrı faz.
