# Sosyal paylaşım görselleri

Paylaşılan görsel tarayıcıda hazırlanır: `src/utils/shareCard.js`, `sahneler/` klasöründeki boş fotoğrafın üstüne kapağı ve yazıları basar.

## `sahneler/`

| Dosya | Boyut | Kullanım |
| --- | --- | --- |
| `<tasarım>-story.jpg` | 1080 × 1920 | Story / Durum |
| `<tasarım>-gonderi.jpg` | 1080 × 1350 | Gönderi |
| `kalem-cizgisi.png` | 36 × 1202, saydam | Alıntının yanındaki çizgi; metnin boyuna uzatılır |

Çizim ve ölçüler `src/utils/shareCardPaint.js` dosyasındadır; bu dosyanın aynısı sunucuda da bulunur ve iki kopya aynı kalmalıdır. Bağlantı önizlemelerinin 1200 × 630 sahneleri `Server/assets/share-preview/` klasöründedir. `betik-*` dosyaları aşağıdaki hazır görsellerin yazısız halidir.

Bir fotoğrafı değiştirirseniz `shareCardPaint.js` içindeki `SCENES` ölçülerini yeni fotoğraftan yeniden ölçün. Tasarımların gerekçesi ve üretim promptları: `docs/paylasim-gorselleri.md`.

## Hazır dosyalar

| Dosya | Kullanım |
| --- | --- |
| `link-preview.jpg` (1200 × 630) | Sunucu içeriğe özel bağlantı önizlemesini hazırlayamazsa kullanılan genel görsel |
| `default.jpg`, `book.jpg`, `chapter.jpg`, `quote.jpg`, `profile.jpg`, `session.jpg` (1080 × 1920) | Görsel hazırlanamazsa kullanılan genel Betik görseli; hepsi aynı dosyadır |

`link-preview.jpg` herkese açık web adresinden erişilebilir olmalıdır; mesajlaşma uygulamaları eski önizlemeleri bir süre saklayabilir. Instagram bağlantıyı görselden aktarmaz; kullanıcı “Bağlantı” etiketini kendisi ekler.
