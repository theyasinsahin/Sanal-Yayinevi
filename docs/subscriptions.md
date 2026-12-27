# Abonelik paketleri

Dört paket vardır: Okur, Yazar, Ev Sahibi ve üçünü birleştiren Betik Yerlisi. Okumak ve yayınlamak hiçbir pakete girmez. Paketler, fiyatlar ve haklar tek dosyadadır: `Server/src/config/plans.js`.

| Paket | Aylık | Yıllık | Öğrenci | Ayrıntı |
| --- | --- | --- | --- | --- |
| Okur (`READER`) | 49 TL | 449 TL | 29 TL (yalnız aylık) | [altını çizme](shared-underlines.md), [karne](weekly-report.md), defter, kişisel öneri, hedefler, çevrimdışı okuma, okuma görünümü |
| Yazar (`AUTHOR`) | 119 TL | 1.099 TL | yok | [Yazar paketi](author-package.md), [yayınevine talep](publisher-offers.md) |
| Ev Sahibi (`HOST`) | 99 TL | 899 TL | yok | [Odalar](session-access.md) |
| Betik Yerlisi (`BUNDLE`) | 179 TL | 1.649 TL | yok | Üçünün hakları, "Yerli" rozeti, erken erişim |

Fiyatlar KDV dahildir ve kuruş cinsinden tam sayı olarak tutulur. Her pakette kişi başına bir kez 7 günlük deneme vardır.

## Haklar

- `entitlementService` tek karar yeridir. Bir özelliği açan servis `entitlements.require(context, 'ANAHTAR')` çağırır. Hak yoksa yanıt `ENTITLEMENT_REQUIRED` kodu, hak anahtarı ve onu içeren paketlerdir; web bunu paket kartı olarak gösterir.
- Haklar istek başına tek sorguyla okunur (`graphql/loaders.js`). Tarihler her okumada karşılaştırılır; geciken bir iş kimseye fazladan hak vermez.
- Haklar açık abonelikten, yöneticinin verdiği ücretsiz paketten ya da yönetici rolünden gelir.
- `tests/entitlementMatrix.test.js` her hakkı sekiz durumda dener ve her hakkın bir sunucu denetimine bağlı olmasını ister. `tests/freeForever.test.js` ücretsiz kalanları korur.
- Paket bitince kullanıcının hiçbir kaydı silinmez. Yeni işlem açılamaz; silmek, kapatmak ve indirmek açık kalır.

## Satış kapalıyken

`SUBSCRIPTIONS_ENABLED=false` iken bugün ücretsiz olan özellikler herkese açıktır (`FREE_UNTIL_SALE`; Okur Analizi ve dışa aktarma bunlara dahil değildir, ilk günden ücretlidir); ayda bir oda sınırı satıştan önce de geçerlidir ([ayrıntı](session-access.md)). Yeni ücretli özellikler yalnızca yöneticilere ve ücretsiz paket verilenlere açıktır. `/paketler` fiyat göstermez.

**Paket önizlemesi:** `PACKAGE_PREVIEW_ENABLED=true` paketleri satış açılmadan gösterir ve üretimde kullanılabilir. `/paketler` kartları ve fiyatları gösterir, alt bilgide "Paketler" bağlantısı çıkar. Paket seçilince ödeme yerine `/paketler/test` ekranı açılır: bilgi istemez, sunucuya bir şey göndermez, hak vermez. Satış açılınca önizleme kendiliğinden kapanır.

## Satın alma ve yenileme

1. Alıcı `/paketler/odeme` sayfasında fatura bilgisini girer, ön bilgilendirme ve cayma istisnası kutularını ayrı ayrı işaretler. Metnin sürümü ve zamanı abonelikle saklanır.
2. Kart bilgisi iyzico'nun formuna girilir. Betik kart bilgisini görmez ve saklamaz.
3. Dönüş ve bildirim yalnızca "sor" işaretidir. Sunucu durumu iyzico'dan sorar; plan, tutar ve para birimi kendi kaydıyla aynı değilse dönem ilerlemez.
4. Her sağlayıcı olayı `SubscriptionEvent` içinde tekildir. Aynı olay iki kez gelirse hiçbir şey değişmez. Hiç gelmezse saatlik `subscriptions` işi sorar.

Kurallar:

- İptal tek adımdır ve dönem sonunda geçerlidir. Alınamayan ödemede haklar 3 gün daha sürer.
- Hatırlatma e-postası aylıkta 3 gün, yıllıkta 7 gün, deneme sonunda 2 gün önce gider.
- Betik Yerlisi'ne geçince tekil paketlerin kalan ödenmiş günleri değerine göre güne çevrilip eklenir. Yerli açıkken tekil paket alınamaz.
- Satın almak için 18 yaş ve gerçek doğum tarihi gerekir. Öğrenci fiyatı `edu.tr` adresine giden kodla açılır, bir yıl geçerlidir. Bitmeden 30 gün önce e-posta gider ve Aboneliğim ekranı yeniden doğrulama sunar. Doğrulanmazsa paket, doğrulamanın bittiği günden sonraki ilk yenilemeden itibaren normal fiyatla sürer (`studentPriceService.js`). E-posta ulaşmadıysa ya da yenilemeye 7 günden az kala gittiyse o yenilemede fiyat değişmez. Normal fiyata geçen biri öğrenci fiyatına, aboneliği iptal edip öğrenci fiyatıyla yeniden alarak döner.
- Alt bilgideki "Paketler" bağlantısı yalnız satış ya da önizleme açıkken görünür.
- Hesap silinince abonelik iptal edilir, kişi bağı ve fatura bilgisi silinir, ödeme kaydı kalır.

## Paket çerçevesi

Paketi olan üyenin profil fotoğrafının çevresinde ince bir çerçeve olur ve profile bakan herkes görür (`User.packageFrame`). Okur mavi, Yazar kiremit, Ev Sahibi hardal, Betik Yerlisi çift turuncu çizgidir; renkler `index.css` içindeki `--package-*` tokenlarıdır. Ücretsiz verilen paket de sayılır. Birden çok paketi olanda sıra Yerli, Yazar, Ev Sahibi, Okur'dur. Yöneticiler paket almadan bütün haklara sahip olduğu için çerçeve taşımaz. Üye çerçeveyi ve rozeti Ayarlar › Gizlilik'ten birlikte gizler. Hangi paketin alındığı başkalarına göründüğü için gizlilik metninde yeri olmalıdır (`TODO(KVKK)`, [liste](legal-todo.md)).

## Betik Yerlisi'nin kendi hakları

- **"Yerli" rozeti:** Profilde adın yanında görünür. Paket çerçevesiyle birlikte gizlenir (aşağıda).
- **Erken erişim:** Bitmiş ama bayrağı kapalı bir özellik `EARLY_ACCESS_FEATURES` ile Yerli üyelere açılır. Özelliğin `config/earlyAccess.js` içinde bir satırı olmalı ve servisi `requireFeature` sormalıdır. Bugün yalnızca `yearInReview` uygundur ve varsayılan olarak hiçbir özellik erken açık değildir.

## Yol haritası (paketlerin dışında)

Yönetici maddeleri `/admin/roadmap` ekranında yazar. Herkes `/yol-haritasi` sayfasını okur; giriş yapan her üye, paketi olsun olmasın, "Oylamada" durumundaki maddelere oy verir. Üye başına madde başına bir oy vardır, geri alınabilir ve puan kazandırmaz. Arşivlenen madde listeden kalkar, oyları durur. Silinen madde oylarıyla birlikte kalıcı olarak gider; başlığı denetim kaydında kalır. Oylar hesapla birlikte silinir.
Bayrak: `ROADMAP_ENABLED` (varsayılan kapalı); paket satışına bağlı değildir. Kapalıyken sayfa ve bağlantıları görünmez, verilmiş oy geri alınabilir.

## Mobil

Uygulamada satın alma yoktur. Kilitli özellikte fiyat, paket adı ya da web bağlantısı gösterilmez; `test/entitlements_test.dart` bu sözcükleri kaynakta arar.

## Ortam değişkenleri

| Değişken | Varsayılan | Açıklama |
| --- | --- | --- |
| `SUBSCRIPTIONS_ENABLED` | kapalı | Satışı açar. Yalnız sandbox yazıldığı için üretimde açıksa sunucu başlamaz. |
| `PACKAGE_PREVIEW_ENABLED` | kapalı | Satıştan önce paketleri gösterir; ödeme yerine test ekranı çıkar. |
| `EARLY_ACCESS_FEATURES` | boş | Yerli üyelere erken açılan bayraklar, virgülle |
| `SUBSCRIPTION_PROVIDER` | iyzico | `fake`: yerel deneme sağlayıcısı, kart ve para yok |
| `IYZICO_BASE_URL`, `IYZICO_API_KEY`, `IYZICO_SECRET_KEY`, `IYZICO_MERCHANT_ID` | yok | Yalnızca sandbox |
| `IYZICO_PLAN_CODES` | yok | `npm run iyzico:plans -- --apply` komutunun çıktısı; satıştaki her fiyat için bir kod ister |

iyzico'da oluşturulmuş bir fiyat değiştirilemez. Yeni fiyat yeni plan kodu ister. Betik Yerlisi satışa hazırdır; daha önce plan kodu üretildiyse komut yeniden çalıştırılmalıdır.

## Doğrulama

```powershell
npm.cmd --prefix Server run test:ci -- tests/entitlement tests/subscription tests/payments.test.js tests/bundle.test.js tests/roadmap.test.js tests/freeForever.test.js
npm.cmd --prefix Client run test:ci -- Packages Roadmap SubscriptionSettings
npm.cmd --prefix Client run test:e2e -- subscription.spec.cjs bundle.spec.cjs underline-lock.spec.cjs
npm.cmd --prefix Server run iyzico:verify -- durum
```

Son komut gerçek sandbox anahtarı ister ve otomatik testlerin parçası değildir.

## Bilinen sınırlar

- iyzico aboneliği gerçek sandbox'ta henüz denenmedi; bütün testler sahte sağlayıcıyla çalışır. Canlı ödeme kodu yoktur.
- E-fatura kesilmez; fatura alanları yalnızca kaydedilir.
- iyzico'daki dönem sonu fiyat değişikliği (`upgrade`) sandbox'ta denenmelidir: `npm run iyzico:verify -- fiyat <abonelik> READER_MONTHLY_STANDARD`.
- Ücretli (biletli) oda yoktur. Ev sahibine para aktarmak iyzico pazaryeri, alt üye işyeri ve vergi düzeni ister.
- Hukuk, KVKK ve muhasebe için bekleyenler: [liste](legal-todo.md).
