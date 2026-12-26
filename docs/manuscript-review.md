# Dosya ön değerlendirmesi

Yazar, kitabı için yapay zekâdan bir ön değerlendirme raporu ister. Rapor bir karar değildir: hiçbir başvuruyu onaylamaz, reddetmez veya sıralamaz. Her ekranda bu açıkça yazar.

## Akış
1. Yazar, yazı masasındaki **Ön Değerlendirme** sekmesinde metin ölçülerini ve en yüksek maliyeti görür. Basım başvurusu sayfası aynı sekmeye bağlanır.
2. İlk istekte onay metnini kabul eder. Onay sürümüyle saklanır (`ManuscriptReviewConsent`) ve istenen an geri çekilir.
3. İstek arka plan kuyruğuna girer. Önce bölümlerden notlar çıkarılır, sonra notlardan rapor yazılır. Rapor hazır olunca yazara bildirim gider.
4. Yazar isterse raporu yayınevleriyle paylaşır ve paylaşımı durdurur. Yeni rapor kendiliğinden paylaşılmaz.

| Kim | Ne görür |
| --- | --- |
| Yazar | Kendi raporu, onayı, paylaşım durumu; mobilde raporun özeti |
| Yönetici | Basım başvurusu incelemesinde salt okunur rapor, gerçek maliyet ve kendi puan formu |
| Yayınevi | Yalnızca yayımlanmış ve yazarın paylaştığı kitabın raporu (`publisherManuscriptReview`) |

Yalnızca yazar istekte bulunabilir, çünkü onay ona aittir. Başvuru incelemedeyse veya onaylandıysa sabitlenmiş basım sürümü, diğer durumda gizli bölümler dahil kayıtlı metin okunur.

## Rapor
Özet; tür, okur kitlesi ve içerik uyarısı önerileri; tutarsızlıklar; güçlü ve geliştirilecek yönler; beş başlıkta (kurgu, karakter, dil, özgünlük, pazar uygunluğu) 1-5 puan ve gerekçe. Metin ölçüleri ve benzer basılı kitaplar yapay zekâsız hesaplanır. Model yalnızca verilen listeden numara seçer; listede olmayan öneri atılır, bu yüzden var olmayan bir tür veya kitap gösterilemez.

## Koruma kuralları
- Onay her sağlayıcı isteğinden önce yeniden sorgulanır; onay yoksa istek gitmez.
- Kitap metni ve başlığı dışında bir şey gönderilmez. Metindeki kişisel bilgiler ve `@kullanıcı` bahsetmeleri maskelenir.
- Aynı metin için ikinci istek yeni maliyet oluşturmaz, var olan raporu döndürür. Bir metin en fazla üç kez denenir.
- En yüksek maliyet kitap sınırını aşıyorsa istek başlamaz. Aylık bütçe dolarsa istek sırada bekler.
- Şemaya uymayan yanıt bir kez yeniden istenir, sonra değerlendirme başarısız olur.
- Hesap silinince raporlar ve editör puanları silinir. Onay kayıtları kanıt olarak kalır (`TODO(KVKK)`: süresi belirlenecek).

## Ortam değişkenleri
| Değişken | Varsayılan | Anlamı |
| --- | --- | --- |
| `AI_MANUSCRIPT_REVIEW_ENABLED` | kapalı | Özelliği açar |
| `MANUSCRIPT_REVIEW_MAX_USD` | 0,5 | Kitap başına en yüksek maliyet |
| `MANUSCRIPT_REVIEWS_PER_MONTH` | 5 | Bir yazarın 30 günde değerlendirebileceği farklı metin |

### Ortak yapay zekâ ayarları
| Değişken | Varsayılan | Anlamı |
| --- | --- | --- |
| `AI_PROVIDER` | `anthropic` | `fake` yalnızca yerelde; üretimde sunucu açılmaz |
| `ANTHROPIC_API_KEY` | yok | Bir özellik açıksa zorunlu. Yalnızca sunucu ortamında tutulur. |
| `AI_MODEL_FAST`, `AI_MODEL_DEEP` | `claude-haiku-5-5` | Fiyatı `aiPricing.js` içinde olmayan model reddedilir |
| `AI_MONTHLY_BUDGET_USD` | 20 | Bütün özelliklerin ortak aylık sınırı |
| `AI_CALL_CACHE_DAYS` | 30 | Yarım kalan iş için yanıtların saklandığı süre |

Bayraklar yalnızca tam olarak `true` değeriyle açılır. Testler her zaman sahte sağlayıcı kullanır.

## Doğrulama
```sh
cd Server
NODE_OPTIONS=--experimental-vm-modules npx jest tests/manuscriptReview.test.js tests/aiInfrastructure.test.js tests/publisherPortal.test.js
MANUSCRIPT_EVAL_MONGO_URI=... npm run manuscripts:evaluate -- --database <ad>
cd ../Client
CI=true npm test -- --watchAll=false ManuscriptReview
npx playwright test book-panels --trace off
cd mobile && flutter test test/manuscript_review_test.dart
```
`manuscripts:evaluate`, editör puanlarını yapay zekâ puanlarıyla karşılaştırır. Yerel olmayan veritabanı için ayrıca `--allow-remote` ister.

## Bilinen sınırlar
- Gerçek anahtarla hiç çalıştırılmadı; doğruluk ve gerçek maliyet ölçülmedi. Bayrağı açmadan önce birkaç kitapla deneyin.
- Çok uzun kitaplar maliyet sınırına takılır.
- Okunabilirlik puanı Türkçe için uyarlanmış bir formüldür, edebî değer ölçmez.
- Mobil ekran salt okunurdur; istek, onay ve paylaşım web sitesindedir.

## KVKK için gerekenler
Bu metinler hukukçu veya proje sahibi tarafından yazılmalıdır. Kodda `TODO(KVKK)` yer tutucuları vardır; bunlar tamamlanmadan üretimde hiçbir yapay zekâ bayrağı açılmamalıdır.

1. **Yorumlar ve kısa metinler için aydınlatma:** Okur yorumlarının özet ve denetim için yurt dışındaki sağlayıcıya gönderildiği.
2. **Kitap metni için onay metni:** `Server/src/services/manuscript/consentText.js`. Metin her değiştiğinde `CONSENT_VERSION` yükseltilir; yazarlara yeniden sorulur.
3. **Yurt dışına aktarımın hukuki dayanağı** ve sağlayıcıyla veri işleme sözleşmesi.
4. **Sağlayıcının saklama ve kullanım koşulları:** Verinin ne kadar tutulduğu, model eğitiminde kullanılıp kullanılmadığı.
5. **Denetim bilgilendirmesi:** Şikayet, itiraz hakkı ve kanıt kopyasının 180 gün saklanması.
6. **Toplu okuma süreleri bilgilendirmesi:** Yazarlara gösterilen toplamlar.
7. **Kullanım koşulları ve gizlilik politikası güncellemesi.**
8. **Silinen hesapların onay kayıtlarının saklama süresi.**
