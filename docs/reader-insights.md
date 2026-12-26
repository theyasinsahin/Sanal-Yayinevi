# Okur analizi

Yazar, yazı masasındaki **Okur Analizi** sekmesinde kitabının bölümlerine ait okuma toplamlarını, paragraflara gelen ilgiyi ve okur yorumlarının özetini görür. Mobil uygulamada aynı toplamların özeti yazı masası menüsünden açılır.

## Veri
- `ChapterReaderStat` okur ve bölüm başına, `ChapterDailyStat` bölüm ve gün başına kabul edilen okuma süresini tutar. İkisi de okuma puanıyla aynı işlem içinde yazılır; puan vermeyen süre ölçülmez.
- Yazarın kendi okuması ve gizli bölümler sayılmaz.
- Bu ölçümden önceki okurlar `insights:backfill` ile eklenir. Süreleri bilinmediği için "tahmini" okur olarak ayrı gösterilir ve oranlara girmez.

## Gösterilenler
- **Okur, kayıp, tamamlama:** Kayıp, önceki bölümün ölçülen okuruna göre hesaplanır. Önceki bölümde yeterli veri yoksa kayıp gösterilmez.
- **Süre:** Ortalama ve ortanca süre, sözcük başına süre. Ortanca hız dakikada `READER_INSIGHTS_SKIM_WPM` sözcüğün üstündeyse bölüm "hızlı geçilmiş" sayılır.
- **Paragraf ilgisi:** Herkese açık yorum ve alıntılar. Yeniden paylaşılan alıntılar sayılmaz.
- **Yorum özeti:** Yapay zekâ temaları, övgüleri, eleştirileri, anlaşılmayan yerleri ve duygu dağılımını çıkarır. Yalnızca yorumlarda birebir geçen alıntılar gösterilir.

## Gizlilik
- Okur adı, kimliği veya tek kişiye ait süre hiçbir yanıtta yer almaz.
- Ölçülen okuru `READER_INSIGHTS_MIN_READERS` sayısından az olan bölümün bütün sayıları, ilgi haritası ve özeti gizlenir. Kural sunucudadır.
- Yalnızca kitabın yazarı ve yöneticiler sorgulayabilir. İnceleme için bekletilen, gizli veya özel yorumlar hiçbir toplama girmez.
- Sağlayıcıya yalnızca yorum metni gider; kullanıcı adı, e-posta ve kimlik gitmez, metindeki kişisel bilgiler maskelenir (`Server/src/services/ai/privacy.js`).

## Ortam değişkenleri
| Değişken | Varsayılan | Anlamı |
| --- | --- | --- |
| `AI_READER_INSIGHTS_ENABLED` | kapalı | Yorum özetlerini açar. Sayılar bundan bağımsız çalışır. |
| `READER_INSIGHTS_MIN_READERS` | 5 | Sayıların görünmesi için gereken okur |
| `READER_INSIGHTS_SKIM_WPM` | 500 | Hızlı geçilmiş sayılan okuma hızı |
| `READER_INSIGHTS_NEW_COMMENTS` | 5 | Özetin yenilenmesi için gereken yeni yorum |
| `READER_INSIGHTS_RUN_USD` | 0,02 | Bir kitabın bir özet çalışmasının üst sınırı |

Bütün ayarlar `Server/src/config/aiAndModeration.js` içindedir. Ortak yapay zekâ ayarları için [ön değerlendirme](manuscript-review.md#ortak-yapay-zekâ-ayarları) belgesine bakın.

## Doğrulama
```sh
cd Server
NODE_OPTIONS=--experimental-vm-modules npx jest tests/readerInsights.test.js tests/chapterReadingStats.test.js
npm run insights:backfill -- --database <ad>
cd ../Client
CI=true npm test -- --watchAll=false ReaderInsights
npx playwright test book-panels --trace off
cd mobile && flutter test test/reader_insights_test.dart
```
`insights:backfill` yalnızca rapor üretir; `--apply` ile yazar, yerel olmayan veritabanı için ayrıca `--allow-remote` ister. Üretimde uygulamadan önce yedek alın.

## Bilinen sınırlar
- Özetler kitap başına günde en çok bir kez yenilenir; uzun tartışmalar örneklenir ve ekranda kaç yorumun okunduğu yazar.
- Yazar metni değiştirince paragraf numarası bulunamayan yorumlar "yeri bulunamayan" olarak sayılır.
- Özetlerin doğruluğu gerçek model ile henüz ölçülmedi.
- `TODO(KVKK)`: Okurlara toplu okuma süresi ölçümünü ve yorumların sağlayıcıya gönderilmesini anlatan aydınlatma metni eksik. Liste [ön değerlendirme](manuscript-review.md#kvkk-için-gerekenler) belgesindedir.
