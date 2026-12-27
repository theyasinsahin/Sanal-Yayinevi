# Abonelik paketleri ve yayınevi teklif sistemi: uygulama planı

- **Durum:** Aşama 1–10 bu dalda uygulandı (27 Aralık 2026). Aşağısı onaylanan plandır; güncel davranış özellik belgelerindedir.
- **Taban:** `develop`, `9e12e5c` (PR #101 birleşmiş hali). Okur analizi, ön değerlendirme ve içerik denetimi bu tabanda var; bu görev onların üstüne kurulur.
- **Kaynak:** 26 Aralık 2026 görev metni ve `betik-gelir-modeli-26-aralik.md`. Çelişirlerse görev metni geçerli.
- **Ek:** [Kaldırma envanteri](abonelik-ve-yayinevi-envanter.md), dosya ve satır düzeyinde.

**Amaç:** Fonlama sistemini kaldırmak, yerine dört abonelik paketini, “Basılsa alırım” listesini, iki yönlü yayınevi teklif sistemini ve herkese ücretsiz yıl sonu özetini kurmak.

**Yaklaşım:** Önce fonlama sökülür ve ödeme soyutlaması ayrılır. Sonra tek bir yetki servisi kurulur; bütün ücretli özellikler ona sorar. Her paket, bu servise bağlanan bağımsız bir dilim olarak gelir.

## 1. Değişmeyen kurallar

- Push, merge, PR, dağıtım ve üretim veritabanı işlemi yok. Render, Vercel ve gizli anahtarlara dokunulmaz.
- Testler gerçek iyzico, LLM, SMTP ya da başka bir dış servise istek atmaz. Sahte sağlayıcı ve sahte saat kullanılır.
- iyzico yalnız sandbox. Kart verisi Betik'e hiç ulaşmaz.
- Para tam sayı kuruş (`...Minor`), KDV dahil.
- Kod tanımlayıcıları İngilizce, arayüz ve belgeler Türkçe.
- Yeni npm ya da pub paketi Yasin onaylamadan kurulmaz.
- Hukuki metinler yalnız sürümlü `TODO(HUKUK)` / `TODO(KVKK)` yer tutucusu.
- Test atlanmaz ve silinmez; yalnız kaldırılan özelliğin kendi testleri gider.
- Basılı kitap kataloğuna dokunulmaz.

## 2. Mevcut koddan çıkan ve planı belirleyen bulgular

| Bulgu | Plana etkisi |
| --- | --- |
| Kitabın yayınlanma ve tamamlanma akışı (`updateDigitalStatus`, `digitalState`) fonlama dosyası `services/print/applicationService.js` içinde. | Klasör doğrudan silinemez. Önce `bookPublicationService.js` içine taşınır. |
| Sunucu, bildirim indekslerinin hazır olmasını (`Notification.createIndexes()`) yalnız basım sistemi açıkken bekliyor. | Kaldırma sırasında koşulsuz hale gelir. Yeni bildirimlerin iki kez gitmemesi `dedupKey` indeksine bağlı. |
| Docker geliştirme ortamı `PRINT_*` değişkenleri olmadan açılmıyor. | `dockerDevelopment.js`, `compose.yaml` ve `docker/bootstrap.py` birlikte değişir. |
| Yöneticinin ön değerlendirme ekranı yalnız basım başvurusunun içinde açılıyor. | Yönetim › Kitaplar'a taşınır. |
| `PrintInterest` modeli zaten var (kitap ve kullanıcı başına tekil). | Koleksiyon ve kayıtlar korunur, yeni kurallar üstüne eklenir. |
| Kimin hangi gün hangi kitabı kaç dakika okuduğu hiçbir yerde tutulmuyor. | Haftalık karne ve yıl sonu özeti için yeni, özel bir günlük kayıt gerekir (`ReadingDay`). Geçmişe dönük doldurulamaz. |
| E-postasını değiştiren kullanıcının `isVerified` değeri `false` oluyor ve yeniden doğrulama yolu yok. | “Basılsa alırım” yalnız doğrulanmış hesabı saydığı için yeniden doğrulama akışı eklenir. |
| Altı çizme bugün en az bir alıcı istiyor (arkadaşa özel satır). | Alıntı defteri için alıcısız kişisel çizgi gerekir (soru E2). |
| `notificationSettings.publishingOffer`, `offerUpdate`, `emailOffers`, `emailDigest` ve `authorSettings.publishingVisible` alanları var ama kullanılmıyor. | Yeni alan açılmaz, bunlar kullanılır. |
| Ön değerlendirme kotası ayarı var: `MANUSCRIPT_REVIEWS_PER_MONTH`, 30 günde 5. | İkinci kota sistemi kurulmaz; yalnız sayı değişir (soru 7). |
| Görev metnindeki `moderationService.screen()` kodda `moderate()` ve `screenFields()` adında (`services/moderation/`). | Yeni metinler bu işlevlerden geçer. |
| Giriş belirteci tarayıcıda `localStorage` içinde. | iyzico formunun betiği uygulama sayfasında çalıştırılmaz; ödeme ayrı, dar izinli bir sunucu sayfasında açılır. |
| Render ücretsiz planda sunucu uyuyor ve SMTP kapıları kapalı. | Zamanlı işler “kaçırdıysa uyanınca tamamlar” biçiminde yazılır. Gerçek e-posta gönderimi için e-posta sağlayıcısı kararı hâlâ gerekli. |

## 3. Aşama 1: Kaldırma

### 3.1 Silmeden önce

1. `develop` başında yerel etiket: `git tag archive/print-funding-2026-12 9e12e5c`. Etiket gönderilmez. Yasin'in çalıştıracağı komut: `git push origin archive/print-funding-2026-12`.
2. `archivePrintFundingData.js` ve testi, modeller silinmeden önce yazılır. Betik modellere değil koleksiyon adlarına bağlıdır.
3. Başka özelliklerin kullandığı parçalar taşınır, testler yeşil kalır, sonra silme başlar.

### 3.2 Taşınacaklar

| Nereden | Nereye | Kim kullanıyor |
| --- | --- | --- |
| `print/applicationService.js`: `digitalState`, `writingState`, `updateDigitalStatus` | `services/bookPublicationService.js` | Kitap ve bölüm resolver'ları, ön değerlendirme, denetim sınıflandırıcısı, yazar zili |
| `bookFundingService.js`: `isPublishedDigitalBook` | `services/bookPublicationService.js` | Kitap resolver'ı, keşif |
| `print/common.js`: `fail`, `id`, `int`, `text`, `hash`, `transact`, `page` | `utils/serviceGuards.js` | Ödeme, yayınevi ve abonelik servisleri |
| `print/iyzicoProvider.js`: istek, imza ve adres doğrulama | `services/payments/iyzicoClient.js` | Abonelik ödemesi |
| `print/paymentProvider.js`: sağlayıcı seçimi | `services/payments/index.js`, `fakeProvider.js` | Abonelik ödemesi |
| `models/printFunding.js`: `PrintInterest` | `models/printInterest.js` | Aşama 4 |
| Web `PrintFunding/shared.jsx`: `money`, `toMinor`, `Feedback`, `Pager` | `utils/money.js`, `components/UI/` | Yayınevi portalı, yeni ekranlar |
| Mobil `funding_shared.dart`: `Notice`, `PanelCard`, `StatGrid` | `lib/core/widgets/panels.dart` | Yönetim, topluluk, basılı kitap, odalar, kitap oluşturma |

Yazarın kendi durum değişikliği bugün `PrintAudit`'e yazılıyor. Bu kayıt fonlamayla birlikte kalkar; başkasının kitabını değiştiren yöneticinin işlemi `AdminAudit`'e yazılır.

### 3.3 Veri

- Koleksiyonlar kodla silinmez. `node src/scripts/archivePrintFundingData.js` varsayılan olarak yalnız sayım yapar. `--export <dizin>` JSON yazar. `--drop` ancak aynı çalıştırmada başarılı dışa aktarımla ve elle verildiğinde siler. `NODE_ENV=production` ise her durumda durur.
- Kapsam: `BookPrintVersion`, `CampaignSupporter`, `CampaignUpdate`, `FundingCampaign`, `FundingLedger`, `FundingPayment`, `FundingPaymentEvent`, `FundingRefund`, `PaymentReservation`, `PrintApplication`, `PrintAsset`, `PrintAudit`, `PrintOutbox`, `PrintPreOrder`, `PrintTariff`, `SandboxCharge`, `Transaction`, `IyzicoCheckout`. `PrintInterest` kapsam dışıdır, yaşamaya devam eder.
- Şifreli adresler dışa aktarımda şifreli kalır.
- `Book` alanları için öneri soru 8'de.
- Eski `PRINT_UPDATE`, `FUNDING_RECEIVED`, `AUTHOR_CAMPAIGN` bildirimleri silinmez. Türler enum'da kalır, yeni kayıt üretilmez, tıklanınca kitap sayfası açılır.

### 3.4 Eski adresler

| Adres | Davranış | Neden |
| --- | --- | --- |
| `/donate/:bookId`, `/print/:bookId` | Kitap sayfasına yönlendirme | Paylaşılmış bağlantılar kitabı açsın |
| `/funding-history`, `/payment/*`, `/admin/print-funding`, `/admin/transactions` | 404 sayfası | Karşılığı kalmadı |
| `/api/print/*`, `/api/payment/*` | 404 | Uç nokta yok |

`PaymentResult` yeniden kullanılmaz; dosyası destek geçmişini açıyor. Yerine `/abonelik/sonuc` yazılır.

Aşama 1 ile Aşama 4 arasında kitap sayfasında basım ilgisi düğmesi görünmez. Eski kayıtlar durur ve Aşama 4'te sayılır.

### 3.5 Kabul ölçütleri

- Envanter araması yalnız “Kalsın” satırlarını ve arşivi buluyor.
- Lint, build ve `security:scan` temiz; ölü içe aktarma yok.
- Yayınla, tamamla, taslağa çek ve bölüm düzenle akışları eskisi gibi çalışıyor.
- 3.4'teki her adres için test var.
- Kaldırılan GraphQL işlemleri şemada yok; `clientGraphqlDocuments.test.js` ve `mobileOperations.test.js` yeşil.
- Docker geliştirme ayarı `PRINT_*` olmadan doğrulanıyor.
- Sunucu, web ve mobil testleri yeşil.

Testler: yeni `removedFunding` (eski işlemler ve uçlar yok) ve `archivePrintFunding` (kuru çalıştırma silmiyor, `--drop` tek başına silmiyor, üretimde duruyor); güncellenen `bookPublication`, `authorBell`, `manuscriptReview`, `moderationClassifier`, `notificationTargets`, `publisherPortal`, `userResolvers`, `mobileAppConfig`, `dockerDevelopment`; web `App.test`, `HowItWorksStory.test`, `BookDashboard.test`, `BookDetail.test`, `PublisherPortal.test`; bütün Playwright dosyaları, çünkü sahte veri değişiyor.

## 4. Yetki ve ödeme tasarımı

### 4.1 Paketler ve haklar

`Server/src/config/plans.js` fiyatları, deneme süresini, hak listesini ve kotaları taşır. Hak anahtarları görev metnindekilerle aynıdır.

| Paket | Aylık | Yıllık | Öğrenci aylık | Haklar |
| --- | --- | --- | --- | --- |
| `READER` | 4900 | 44900 | 2900 | 7 `READER_*` |
| `AUTHOR` | 11900 | 109900 | yok | 7 `AUTHOR_*` |
| `HOST` | 9900 | 89900 | yok | 7 `HOST_*` |
| `BUNDLE` | 17900 | 164900 | yok | Üçünün birleşimi, `BUNDLE_BADGE`, `EARLY_ACCESS` |

### 4.2 `entitlementService`

```js
list(userId, { now, session }) // → Set<string>
has(userId, key)               // → boolean
require(context, key)          // → yoksa GraphQLError ENTITLEMENT_REQUIRED
```

- Tek doğruluk kaynağı budur. Resolver ve servisler abonelik koleksiyonuna doğrudan bakmaz.
- Etkin abonelikler ve ücretsiz paketler tek sorguda gelir (`$unionWith`). `loaders.entitlements` istek başına önbellekler.
- Hata uzantıları: `{ code: 'ENTITLEMENT_REQUIRED', entitlement, plans: ['AUTHOR','BUNDLE'] }`. Mobil istemci `plans` alanını göstermez.
- Süresi dolmuş kayıt, zamanlı iş henüz çalışmamış olsa bile hak vermez; tarih her okumada karşılaştırılır.
- Bayrak kapalıyken bugün ücretsiz olan haklar herkese açılır: `READER_UNDERLINE`, `AUTHOR_NAMED_READERS`, `AUTHOR_CHAPTER_ANALYTICS`, `AUTHOR_MANUSCRIPT_REVIEW`, onaylı oda sahiplerine `HOST_MULTI_ROOMS` ve `HOST_PRIVATE_ROOMS`. Diğerleri yalnız yöneticiye ve ücretsiz paket verilene açıktır.

Hakkın denetlendiği yer:

| Hak | Sunucuda denetleyen işlem |
| --- | --- |
| `READER_UNDERLINE` | `createSharedHighlight` |
| `READER_QUOTE_NOTEBOOK` | Bütün `notebook*` yazma işlemleri ve dışa aktarma ucu |
| `READER_WEEKLY_REPORT` | Karne işi, `weeklyReport` sorgusu |
| `READER_AI_RECOMMENDATIONS` | `personalRecommendations` |
| `READER_GOALS` | `setReadingGoal` |
| `READER_OFFLINE` | `offlineBook` sorgusu |
| `READER_THEMES` | `updateReaderAppearance`; paket bitince okuyucu varsayılan görünümü döner |
| `AUTHOR_NAMED_READERS` | `getBookReaders` (liste); toplamlar ayrı ve ücretsiz `bookReaderTotals` |
| `AUTHOR_CHAPTER_ANALYTICS` | `bookReaderInsights` ve özet işi |
| `AUTHOR_MANUSCRIPT_REVIEW` | `requestManuscriptReview` |
| `AUTHOR_PRINT_EXPORT` | `requestBookExport` ve indirme ucu |
| `AUTHOR_BETA_ROOM` | `createSession` (`purpose: BETA`) |
| `AUTHOR_SCHEDULED_CHAPTERS` | `scheduleChapter` |
| `AUTHOR_PUBLISHER_REQUESTS` | `estimatePrint`, `sendOfferRequest` |
| `HOST_MULTI_ROOMS`, `HOST_PRIVATE_ROOMS` | `createSession` |
| `HOST_SCHEDULE`, `HOST_COHOST`, `HOST_ROOM_STATS`, `HOST_ARCHIVE`, `HOST_ROOM_PAGE` | `scheduleSessionEvent`, `setSessionCoHosts`, `sessionStats`, `saveSessionNote`, `updateSessionPage` |
| `BUNDLE_BADGE` | `User.isLocal` alanı |
| `EARLY_ACCESS` | `earlyAccessFeatures` |
| (yok, 27.12.2026: oy verme herkese açık) | `voteRoadmapItem` |

Bu tablo aynı zamanda bir testtir: yetki matrisi testi hak listesini `plans.js`'ten okur ve denetleyen işlemi olmayan hak bulursa düşer.

Bayraklar yalnız `config/environment.js` içinde okunur ve yalnız tam olarak `true` değeriyle açılır. Üretimde varsayılan kapalıdır.

| Bayrak | Kapalıyken |
| --- | --- |
| `SUBSCRIPTIONS_ENABLED` | Satış ekranı ve ödeme uçları kapalı; haklar yukarıdaki kurala göre |
| `PRINT_INTEREST_ENABLED` | Düğme ve sayı görünmez, kayıt alınmaz |
| `PUBLISHER_OFFERS_ENABLED` | Kuruluş yönetimi açık (hazırlık için); hesaplayıcı, talep, keşif ve teklif kapalı |
| `WEEKLY_REPORT_ENABLED` | Karne işi çalışmaz, sayfa görünmez |
| `AI_RECOMMENDATIONS_ENABLED` | Pakette basit öneri gösterilir |
| `YEAR_IN_REVIEW_ENABLED` | İş çalışmaz, sayfa görünmez |
| `ROADMAP_ENABLED` | Yol haritası sayfası ve bağlantıları görünmez |

`AI_RECOMMENDATIONS_ENABLED` ayrıca `aiAndModeration.js` içindeki özellik listesine bağlanır; böylece bütçe ve başlangıç kontrolleri ona da uygulanır.

### 4.3 Abonelik ömrü

```text
checkout → TRIALING → ACTIVE → (yenileme) ACTIVE
                         ├→ PAST_DUE → ACTIVE | EXPIRED
                         └→ CANCELED (dönem sonuna kadar haklar sürer) → EXPIRED
```

- `startSubscription` sunucudaki fiyatla bir `SubscriptionCheckout` açar. Plan ya da tutar istemciden alınmaz.
- Dönüş adresi yalnız belirteci taşır. Sunucu sonucu iyzico'dan kendisi sorgular, plan kodunu ve tutarı kayıtla karşılaştırır. Uyuşmazsa hak açılmaz, kayıt `MISMATCH` olur ve yöneticiye düşer.
- Bildirimler `X-IYZ-SIGNATURE-V3` ile doğrulanır, `iyziReferenceCode` ile tekilleşir. Bildirimde tutar yok; bu yüzden her bildirim yalnız “git, iyzico'ya sor” işaretidir.
- Bildirim ucu imzayı ham gövdeden doğruladığı için `express.json()` satırından önce bağlanır. İmzasız bildirim reddedilir; böyle bir hesapta mutabakat işi eksikleri tamamlar.
- **Bildirim hiç gelmezse:** iyzico üç denemeden sonra bırakıyor. Günlük mutabakat işi, dönemi bitmiş ama yenilemesi görülmemiş ve yarım kalmış kayıtları iyzico'dan sorgular.
- **Sıra dışı gelirse:** Dönem yalnız ileri gider; eski bir “başarısız” olayı yeni ödenmiş dönemi geri almaz.
- Ödeme sayfası `GET /api/subscriptions/checkout/:id`: tek kullanımlık, 30 dakika geçerli, yalnız iyzico kaynaklarına izin veren ayrı bir CSP ile.
- 7 günlük deneme kullanıcı ve paket başına bir kez. iyzico'da deneme süresi plana bağlı olduğundan her fiyat için denemeli ve denemesiz iki ödeme planı gerekir (9 fiyat, 18 plan). Fiyat sonradan değiştirilemiyor; yeni fiyat yeni plan kodu demek. Planları `syncIyzicoPlans.js` oluşturur (varsayılan `--dry-run`, yalnız sandbox).
- Hatırlatma: aylıkta 3, yıllıkta 7 gün önce. Deneme bitiminden 2 gün önce de gider, çünkü ilk tahsilat o zaman olur. `SubscriptionNotice` tekilliğiyle bir kez gönderilir.
- Hesap silinirken önce iyzico'da iptal edilir. İptal başarısızsa hesap yine silinir, iptal işi başarılı olana kadar yeniden dener ve yöneticiye görünür.

### 4.4 iyzico hakkında doğrulananlar ve açık noktalar

Resmî belgelere göre:

- Abonelik eklentisi panelden ayrıca açılıyor. İlk 3 ay ücretsiz, sonra 199 TL ([ürün sayfası](https://docs.iyzico.com/en/products/subscription)).
- Paket değiştirme yalnız aynı ürün ve aynı ödeme aralığı içinde mümkün ([işlemler](https://docs.iyzico.com/en/products/subscription/subscription-implementation/subscription-transactions)).
- Ödeme planında yalnız ad ve deneme süresi güncellenebiliyor ([ödeme planı](https://docs.iyzico.com/en/products/subscription/subscription-implementation/payment-plan)).
- Bildirim imzası hesapta ayrıca açtırılıyor; adres entegrasyon@iyzico.com ([webhook](https://docs.iyzico.com/en/advanced/webhook)).

Belgede cevabı olmayanlar. Bunları `verifyIyzicoSubscriptions.js` betiği sandbox'ta dener; betiği Yasin kendi sandbox anahtarlarıyla çalıştırır:

1. Abonelik eklentisi sandbox hesabında açılabiliyor mu?
2. İptal hemen mi, dönem sonunda mı işliyor?
3. TC kimlik no, telefon ve adres zorunlu mu? Zorunluysa bu yeni bir kişisel veri olur: `TODO(KVKK)`.
4. Anında yükseltmede fark nasıl hesaplanıyor?

Tasarım bu cevaplara bağlı kalmayacak şekilde kuruldu: dönem sonuna kadar hakkı Betik tutar, kalan süreyi Betik hesaplar. Kart saklayıp tahsilatı kendimiz yapmak gibi bir yönteme sormadan geçilmez.

## 5. Veri modelleri

Hesap silme sütunu `eraseLinkedRecords` içine eklenecek davranıştır.

### 5.1 Abonelik ve kullanıcı

| Model | Alanlar | İndeks ve tekillik | Silme ve saklama |
| --- | --- | --- | --- |
| `Subscription` | `userId`, `plan`, `period`, `priceVariant`, `priceMinor`, `status`, `open`, `currentPeriodStart`, `currentPeriodEnd`, `creditDays`, `cancelAtPeriodEnd`, `trialEndsAt`, `provider`, `providerRefs`, `consents[{type,version,at}]`, `invoice{type,name,address,taxId}` | Kısmi tekil `{userId, plan}` (`open: true`); `{status, currentPeriodEnd}` | Hesap silinince iyzico'da iptal; mali kayıt kişisel bağı kesilerek kalır, süre `TODO(MUHASEBE)` |
| `SubscriptionCheckout` | `userId`, `plan`, `period`, `variant`, `amountMinor`, `trial`, `consents`, `token`, `state`, `expiresAt` | Tekil `token`; `{userId, state}` | Sonuçlanmamış kayıt 7 günde TTL ile silinir |
| `SubscriptionEvent` | `eventId`, `subscriptionId`, `type`, `amountMinor`, `periodStart`, `periodEnd`, `processedAt` | Tekil `eventId`; `{subscriptionId, createdAt}` | `Subscription` ile aynı; ham gövde ve kart bilgisi saklanmaz |
| `SubscriptionNotice` | `subscriptionId`, `kind`, `periodEnd`, `sentAt` | Tekil `{subscriptionId, kind, periodEnd}` | 13 ay TTL |
| `ComplimentaryGrant` | `userId`, `plan`, `startsAt`, `endsAt`, `reason`, `grantedBy`, `revokedAt` | `{userId, endsAt}` | Hesapla silinir; `AdminAudit` kalır |
| `StudentVerification` | `userId`, `emailHash`, `verifiedAt`, `expiresAt` | Tekil `emailHash`; tekil `userId` | 1 yıl geçerli; hesapla silinir. Okul adresi açık saklanmaz |
| `JobRun` | `name`, `key`, `state`, `leaseUntil`, `attempts`, `finishedAt` | Tekil `{name, key}` | 400 gün TTL |
| `User` (ek) | `birthDate` (yalnız tarih), `birthDateSource`, `personalRecommendations` | yok | Hesap silinince temizlenir |

### 5.2 Yazar, basım ilgisi ve yayınevi

| Model | Alanlar | İndeks ve tekillik | Silme ve saklama |
| --- | --- | --- | --- |
| `Chapter` (ek) | `publishAt`, `scheduleState` | Kısmi `{scheduleState, publishAt}` | Bölümle |
| `BookExport` | `bookId`, `authorId`, `format`, `contentHash`, `state`, `file` | Tekil `{bookId, format, contentHash}` | Dosya 7 gün |
| `PrintInterest` (var) | `userId`, `bookId`, `createdAt` | Tekil `{bookId, userId}` | Hesapla ve geri alınca silinir |
| `BookDiscoveryStat` | `bookId`, `interestCount`, `readerCount`, `finishedCount`, `completionRate`, `refreshedAt` | Tekil `bookId`; sıralama başına bir indeks | Yeniden hesaplanabilir; kimlik içermez |
| `Publisher` | `name`, `shortName`, `logoUrl`, `intro`, `genreIds`, `interestThreshold` (100–300, 200), `responseDays`, `isPartner`, `contractVersion`, `memberIds`, `isActive`, `successFeeRule`, `dealTemplates[]` | Tekil `shortName`; tekil `memberIds` (kişi tek kuruluşta) | Pasifleştirilir, silinmez |
| `PublisherPriceTable` | `publisherId`, `version`, `updatedAt`, `validUntil`, `rows[{size,pagesMin,pagesMax,paper,cover,innerColor,tiers[{quantity,unitMinor,totalMinor}]}]` | Tekil `{publisherId, version}` | Eski sürümler tahmin için kalır |
| `OfferRequest` | `bookId`, `authorId`, `publisherId`, `specs`, `estimateSnapshot`, `dossierSnapshot`, `consent{version,at}`, `contactShare`, `status`, `open`, `statusHistory` | Kısmi tekil `{bookId, publisherId}` (`open: true`); `{publisherId, status}`; `{authorId, createdAt}` | Hesap silinince dosya ve iletişim bilgisi silinir, durum satırı kimliksiz kalır; kapanandan 24 ay sonra dosya silinir |
| `PublisherOffer` | `publisherId`, `bookId`, `authorId`, `dealType`, `terms`, `validUntil`, `status`, `open`, `statusHistory` | Kısmi tekil `{publisherId, bookId}` (`open: true`); `{authorId, createdAt}`; `{open, validUntil}` | Aynı |
| `OfferMessage` | `parentType`, `parentId`, `side`, `senderId`, `text` | `{parentId, createdAt}` | Kapanandan 24 ay sonra ve hesapla silinir |
| `PublisherBlock` | `authorId`, `publisherId` | Tekil ikili | Hesapla silinir |
| `SuccessFee` | `publisherId`, `bookId`, `sourceType`, `sourceId`, `dealType`, `reportedAt`, `confirmedAt`, `amountMinor`, `rule`, `status`, `note` | Tekil `{sourceType, sourceId}` | Mali kayıt, süre `TODO(MUHASEBE)` |

### 5.3 Odalar, okur ve yıl sonu

| Model | Alanlar | İndeks ve tekillik | Silme ve saklama |
| --- | --- | --- | --- |
| `Session` (ek) | `purpose` (`ROOM`, `BETA`), `coHostIds` (en çok 3), `rules` | `{createdBy, createdAt}` | Bugünkü kural |
| `SessionEvent` | `sessionId`, `title`, `startsAt`, `durationMinutes`, `remindedAt`, `isCanceled` | `{sessionId, startsAt}`; `{remindedAt, startsAt}` | Odayla |
| `SessionEventReminder` | `eventId`, `userId` | Tekil ikili | Hesapla silinir |
| `SessionNote` | `sessionId`, `eventId`, `authorId`, `text`, `publishedAt` | `{sessionId, createdAt}` | Odayla |
| `ReadingDay` | `userId`, `bookId`, `day` (İstanbul), `seconds`, `chapterIds` | Tekil `{userId, bookId, day}`; `{userId, day}` | 14 ay TTL; hesapla silinir |
| `NotebookEntry` | `ownerId`, `source` (`LINE`, `QUOTE`), `sourceId`, `bookId`, `chapterId`, `text`, `note`, `collectionIds` | Tekil `{ownerId, source, sourceId}`; `{ownerId, createdAt}`; `{ownerId, collectionIds}` | Hesapla silinir; yönetim kaynaklarına eklenmez |
| `NotebookCollection` | `ownerId`, `name` | Tekil `{ownerId, name}` | Hesapla silinir |
| `WeeklyReport` | `userId`, `weekStart`, `data`, `previous`, `imageToken`, `emailState` | Tekil `{userId, weekStart}`; tekil `imageToken` | 13 ay; hesapla silinir |
| `ReadingGoal` | `userId`, `period`, `kind`, `target`, `startsAt`, `endsAt` | Kısmi tekil `{userId, period, kind}` (etkin) | Hesapla silinir |
| `PersonalRecommendation` | `userId`, `weekStart`, `items[{bookId, reason}]`, `inputHash` | Tekil `{userId, weekStart}` | 5 hafta TTL; ayar kapanınca hemen silinir |
| `RoadmapItem`, `RoadmapVote` | Başlık, açıklama, durum; `itemId`, `userId` | Oy tekil `{itemId, userId}` | Oy hesapla silinir |
| `YearInReview` | `userId`, `year`, `data`, `imageToken`, `computedAt` | Tekil `{userId, year}` | Hesapla silinir |

### 5.4 Zamanlı işler

Tek bir küçük `services/scheduler.js` kurulur; sökülen basım kuyruğunun yerini alır. Yapay zekâ işleri bugünkü `AiJob` kuyruğunda kalır. Her iş `JobRun {name, key}` ile bir kez çalışır, süreli kiralama kullanır ve sunucu uyuduysa uyanınca tamamlar.

| İş | Ne zaman |
| --- | --- |
| Abonelik süre bitimi, mutabakat, hatırlatma | Saatlik, günlük |
| Planlı bölüm yayını, oturum hatırlatması | Her dakika |
| Teklif süresi, keşif sayıları | Saatlik |
| Haftalık karne | Pazartesi 09:00. Kaçırıldıysa çarşamba sonuna kadar gönderilir, sonrasında yalnız sayfa oluşur |
| Yıl sonu özeti | Yılda bir |

Render ücretsiz planda işler sunucu uyanana kadar bekler. Planlı bölüm yayınının dakikası dakikasına çalışması sürekli açık sunucu ister.

## 6. Aşamalar

Her aşama ayrı commit grubudur ve sonunda durulur. Rapor biçimi görev metnindeki gibi olur. Her aşamanın sonunda: sunucu ve web `test:ci`, iki lint, web build, `security:scan`, ilgili Playwright dosyaları (`--trace off`), mobil değiştiyse `flutter analyze` ve `flutter test`, `git diff --check`.

### Aşama 2: Abonelik altyapısı ve doğum tarihi

Bağımlılık: 1. Alt dilimler:

- **2a** `plans.js`, `environment.js` bayrakları, `entitlementService`, `ComplimentaryGrant`, yönetici ekranı. *İlk test edilebilir dilim: yönetici bir test kullanıcısına paket verir, hak açılır.*
- **2b** `services/payments/` (`startCheckout`, `retrieveCheckout`, `retrieveSubscription`, `cancel`, `retryPayment`, `verifyWebhook`), sahte sağlayıcı, abonelik servisi, `routes/subscriptionRoutes.js`, `scheduler.js`, mutabakat, hatırlatma.
- **2c** `/paketler`, Ayarlar › Aboneliğim, `/abonelik/sonuc`, `EntitlementCard`, öğrenci doğrulama. Mobilde hakları tanıma ve kilit metni.
- **2d** Doğum tarihi: web kaydı, Google tamamlama adımı, mobil kayıt, `backfillBirthDates.js`, `isAdult`. E-posta yeniden doğrulama.
- **2e** `ReadingDay` kaydı (soru E1 onaylanırsa).

Google ile yeni gelen kişi için hesap hemen açılmaz. Sunucu 15 dakikalık imzalı bir kayıt belirteci verir, hesap doğum tarihiyle birlikte oluşur. Böylece doğum tarihsiz yeni hesap hiç oluşmaz.

Kabul ölçütleri:

- Hak matrisi 8 durumda doğru; `entitlementService` istek başına tek sorgu yapıyor.
- Deneme, yenileme, başarısız tahsilat, iptal ve süre bitimi ilerletilen saatle doğru.
- Aynı bildirim iki kez gelince tek etki oluyor; hiç gelmeyince mutabakat tamamlıyor.
- Tutar, plan ya da imza uyuşmazlığında hak açılmıyor.
- İki onay kutusu ayrı ve sürümlü saklanıyor.
- Mobilde fiyat, satın alma düğmesi ve bağlantı yok.
- Göç ikinci çalıştırmada değişiklik yapmıyor; doğum tarihi hiçbir herkese açık yanıtta yok.

Testler: `featureFlags`, `entitlements`, `entitlementMatrix`, `freeForever`, `subscriptionReminders`, `subscriptions`, `subscriptionWebhooks`, `payments`, `scheduler`, `complimentary`, `studentVerification`, `birthDate`, `emailVerification`, `readingDays`; web `Plans`, `SubscriptionSettings`, `EntitlementCard`, `Register`; Playwright `subscription.spec.cjs`; mobil `entitlements_test.dart`.

### Aşama 3: Yazar paketi

Bağımlılık: 2a. Adlı liste ile ücretsiz toplamların ayrılması, analiz ve ön değerlendirmenin bağlanması, kota, beta odası, planlı bölüm. PDF/EPUB yalnız soru 9 onaylanırsa.

- Planlı bölüm `isHidden: true` ile bekler; bugünkü bütün gizlilik denetimleri geçerlidir. Zamanı gelince tek bir koşullu yazma yayınlar, bildirim yalnız o yazmayı kazanan işten gider. Metin denetimi yayın anında yapılır.
- Ayarlar'daki “yazar okuduğumu görebilsin” açıklaması netleşir: açıkken adın, Yazar paketi olan yazara görünür (`TODO(KVKK)`).
- Kabul: paketsiz yazar toplamları görüyor, listeyi isterse `ENTITLEMENT_REQUIRED` alıyor. `authorCanSeeReading` kapalı okur anonim kalıyor. Planlı bölüm zamanından önce hiçbir yoldan (doğrudan adres, arama, sayaç, bildirim) görünmüyor. İkinci beta odası reddediliyor.
- Testler: `readingShelves` (güncel), `readerInsights`, `manuscriptReview`, `scheduledChapters`, `betaRoom`, `bookExport`; web `BookDashboard`, `BookReaders`; mobil okur listesi ve yazma ekranları.

### Aşama 4: Basılsa alırım ve yazardan yayınevine talep

Bağımlılık: 2a, 1. Alt dilimler: **4a** basım ilgisi ve eşik bildirimleri; **4b** `Publisher`, fiyat tablosu, şablonlar, yönetim; **4c** hesaplayıcı; **4d** talep, dosya, yazışma, iletişim paylaşımı.

- Sayı yalnız doğrulanmış, etkin ve silinmemiş hesapları sayar. Yazarın kendi kitabı için oyu kabul edilmez. 50, 100 ve 200 bildirimleri bir kez gider; sayı düşüp yeniden çıksa da tekrarlanmaz.
- Yazışma mevcut mesajlaşmaya eklenmez, talebe bağlı olur. Nedenleri: yayınevi tek kişi değil birden çok üye; mesajlaşma tarafların profilini açıyor; talep kapanınca yazışma da kapanmalı ve ayrı saklama süresi olmalı.
- Dosya anlık görüntüdür. Alan listesi beyaz listeyle kurulur: özet, seçilen örnek bölümler, okur sayısı, bitirme oranı, ilgi sayısı. 5'ten az okurda oran “yeterli veri yok” olur.
- Talepler, basım ilgisi ve teklifler `rateLimit.js` içinde ayrı hız sınırı alır.
- Süresi geçmiş fiyat tablosuyla hesap yapılmaz, ekran nedenini söyler.
- Sayfa tahmini kelime sayısından gelir ve değiştirilebilir. Bölme sayısı ebat başına `config/publishing.js` içindedir.
- Kabul: eşik altı, tamamlanmamış, telif şikâyetli ya da kaldırma kararı olan kitap reddediliyor. Onay başka yayınevine geçerli değil. Durum yalnız izin verilen yönde ilerliyor.
- Testler: `printInterest`, `publishers`, `printEstimate`, `offerRequests`, `offerPrivacy`; web `PrintInterestButton`, `PrintCalculator`, `AuthorPublishingTab`; Playwright `author-offer-request.spec.cjs`.

### Aşama 5: Yayınevinden teklif

Bağımlılık: 4. Keşif, `PublisherOffer`, engelleme ve ayar, e-posta, `SuccessFee`, imza öncesi sayfa, yönetim ekranları, mobil liste, ayrıntı ve yanıt.

- Keşif yalnız tamamlanmış ve herkese açık dijital kitapları, toplu sayılarla gösterir. Ön değerlendirme raporu yalnız yazar paylaştıysa görünür.
- Kuruluşa bağlı olmayan `PUBLISHER` hesabı keşfi ve talepleri göremez.
- Yazar aynı anda kabul ederken yayınevi geri çekerse yalnız ilk yazma geçerli olur.
- Kabul: aynı kitaba ikinci açık teklif reddediliyor; kapalı ayar ya da engelde teklif gönderilemiyor; süresi dolan teklif kabul edilemiyor; `AUTHOR_FUNDED` anlaşmada pay `WAIVED`; “anlaşma imzalandı” yalnız iki taraf onaylayınca kayıt üretiyor.
- Testler: `publisherDiscovery`, `publisherOffers`, `successFees`, `offerPrivacy` (genişler); web `PublisherPortal`, `OfferForm`, `AdminPublishers`; Playwright `publisher-offer.spec.cjs`; mobil `offers_test.dart`.

### Aşama 6: Ev Sahibi paketi

Bağımlılık: 2a. Oda kuralı, takvim ve hatırlatma, ortak ev sahibi, istatistik, not ve arşiv, oda sayfası.

- Aylık hak İstanbul ayına göre `createdAt` ile sayılır; silinen oda hakkı geri vermez.
- Hatırlatma, takvimden “hatırlat” diyen kişilere gider.
- Süre istatistiği planlanan oturum süresinden ve ilk ile son mesaj arasından hesaplanır. Kimin odada olduğunu izleyen yeni bir takip kurulmaz.
- Ortak ev sahibi içeriği yönetebilir; odayı silemez, başka ortak ekleyemez.
- Ücretli oda yok. Para aktarımı iyzico pazaryeri, alt üye işyeri ve vergi kurgusu ister; ayrı görevdir.
- Testler: `sessionLimits`, `sessionEvents`, `sessionCoHosts`, `sessionStats`, `sessionPages`, bugünkü `sessionAccess` ve `sessionLifecycle`; web `SessionsPage`, `SessionDetail`; mobil oda ekranları.

### Aşama 7: Okur paketi

Bağımlılık: 2a, 2e. Sıra: **7a** altını çizme kilidi, **7b** defter, **7c** karne, **7d** kişisel öneri, **7e** hedefler, **7f** çevrimdışı okuma, **7g** temalar.

- Defter dışa aktarmada önce Markdown gelir, paket istemez. PDF, soru 9'daki paketi kullanır.
- Karnede birden çok türü olan kitabın süresi türlere eşit bölünür, toplam gerçek süreyi aşmaz.
- E-posta şablonu `previewEmails.js` ile önizlenir; “bu hafta okuma yok” şablonu, okuması olmayan ama puan ya da rozet gibi başka etkinliği olan kullanıcıya gider.
- Karne görseli `/api/reports/:imageToken.png` adresindedir. Belirteç rastgeledir; adreste ve görselde ad, e-posta ya da kimlik yoktur.
- Kişisel öneri `personalRecommendationService` içinde, ortak `llmClient`, `defineAiJob` ve bütçeyle çalışır. Modele yalnız takma numaralı adaylar, tür ve etiketler gider. Dönen numara aday listesinde yoksa atılır. Bütçe biterse, bayrak kapalıysa, ayar kapalıysa ya da kullanıcı 18 yaş altıysa basit öneri gösterilir. Kitap erişilebilirliği gösterim anında yeniden denetlenir.
- Tema kapsamı: 4 zemin (kâğıt, sepya, gri, gece mavisi), 4 yazı tipi (depoda lisansı uygun olanlar), satır aralığı ve genişlik. Karanlık mod ve bugünkü yazı boyutu ücretsiz kalır.
- Kabul: paylaşılan çizgiler pakete bakılmadan görünüyor; başka kullanıcı ve yönetici not okuyamıyor; pazar 23:59 ve pazartesi 00:00 doğru haftaya yazılıyor; iş iki kez çalışınca tek kayıt ve tek e-posta oluyor; etkinlik yoksa e-posta gitmiyor; e-postada satış çağrısı yok.
- Testler: `sharedHighlights` (güncel), `notebook`, `weeklyReport`, `weeklyReportEmail` (anlık görüntü), `weeklyReportImage`, `personalRecommendations`, `readingGoals`, `offlineBook`; web `BookReader.test`, `Notebook`, `WeeklyReportPage`; Playwright `underline-lock.spec.cjs`; mobil `offline_reading_test.dart`.

### Aşama 8: Betik Yerlisi

Bağımlılık: 3, 6, 7. “Yerli” rozeti (gizlenebilir), `config/earlyAccess.js`, `RoadmapItem` ve `RoadmapVote`, yönetim ekranı. `BUNDLE` planı Aşama 2'de tanımlanır ama satışa bu aşamada açılır. Testler: `bundle`, `roadmap`, web `RoadmapPage`.

### Aşama 9: Yıl sonu özeti

Bağımlılık: 2e. `yearInReviewService`, yıllık iş, `/yilin/:year`, kartlar, örnek veri betiği. Okurun bütün verisi yalnız kendisine görünür; paylaşılan kartta özel satır yer almaz. Yazar özetinde 5'ten az okur gizlenir. Testler: `yearInReview`, `yearInReviewImage`, web `YearInReviewPage`.

### Aşama 10: Belgeler

`subscriptions.md`, `publisher-offers.md`, `print-interest.md`, `weekly-report.md`, `year-in-review.md`; `publisher-portal.md`, `session-access.md`, `testing.md`, `README.md` güncellemesi. Hukuk, KVKK ve muhasebe listesi tek yerde toplanır.

## 7. İzlenebilirlik tablosu

“E” sütunu aşamadır. Uzantısı yazılmayan testler `Server/tests/<ad>.test.js`, `.test` ile bitenler web bileşen testleridir.

| Madde | E | Sunucu | GraphQL ya da uç | Ekran | Test |
| --- | --- | --- | --- | --- | --- |
| §1 Ortak yapay zekâ altyapısı | 7 | `services/ai/*` | yok | yok | `aiInfrastructure`, `personalRecommendations` |
| §1 Metin denetimi: teklif, oda sayfası, defter | 4–7 | `moderation/cases.js` `moderate()` | ilgili yazma işlemleri | Uyarı metni | `offerRequests`, `sessionPages`, `notebook` |
| §2 Altı bayrak, tek yer, üretimde kapalı | 2a | `config/environment.js` | `appFeatures` | Menüler | `featureFlags` |
| §3 Sunucu kaldırma | 1 | Envanter | Kaldırılan işlemler | yok | `removedFunding` |
| §3 iyzico soyutlamasını taşıma | 1–2b | `services/payments/` | yok | yok | `payments` |
| §3 `Book` fonlama alanları | 1 | `models/book.js` | `book.graphql` | Kart, ayrıntı | `clientGraphqlDocuments` |
| §3 Veri arşiv betiği | 1 | `archivePrintFundingData.js` | yok | yok | `archivePrintFunding` |
| §3 Web kaldırma, eski rotalar | 1 | yok | yok | `App.js`, 3.4 | `App.test`, güncel bileşen testleri |
| §3 Landing “Basılsın” | 1 | yok | yok | `steps.js` | `HowItWorksStory.test` |
| §3 Portaldan kampanya | 1 | `publisherService` | `publisher.graphql` | `PublisherPortal` | `publisherPortal` |
| §3 `User.isPremium` | 1 | `user.js`, `googleAuthRoutes.js` | `user.graphql` | yok | `userResolvers`, `google-login` |
| §3 Mobil kaldırma | 1 | `mobileAppService` | `mobileApp.graphql` | Rotalar, menü | `flutter test`, `mobileOperations` |
| §3 Belgeler arşivi | 1 | yok | yok | `docs/archive/` | Envanter araması |
| §4 Paketler ve haklar | 2a | `plans.js` | `plans` | `/paketler` | `entitlementMatrix` |
| §4 `Subscription`, `SubscriptionEvent` | 2b | `subscriptionService` | `mySubscriptions` | Aboneliğim | `subscriptions` |
| §4 `ComplimentaryGrant` | 2a | `complimentaryService` | `grantComplimentary`, `revokeComplimentary` | `/admin/subscriptions` | `complimentary` |
| §4 `entitlementService` | 2a | `entitlementService`, `loaders.js` | `me.entitlements` | `EntitlementCard` | `entitlements`, `performance` |
| §4 Başlat, iptal, sürdür | 2b | `subscriptionService` | `startSubscription`, `cancelSubscription`, `resumeSubscription` | `/paketler`, Aboneliğim | `subscriptions`, `subscription.spec` |
| §4 İmza, tekillik, tutar | 2b | `subscriptionRoutes` | `/api/subscriptions/callback`, `/webhook` | `/abonelik/sonuc` | `subscriptionWebhooks` |
| §4 Hatırlatma e-postası | 2b | `scheduler`, `templates.js` | yok | E-posta | `subscriptionReminders` |
| §4 İki onay kutusu | 2c | `config/legalVersions.js` | `startSubscription` girdisi | Ödeme öncesi ekran | `subscriptions`, `Plans.test` |
| §4 Fatura alanları | 2c | `Subscription.invoice` | aynı | Ödeme öncesi ekran | `subscriptions` |
| §4 Bayrak kapalı davranışı | 2a | `entitlementService` | yok | yok | `entitlements` |
| §4 Mobil kurallar | 2c | hata kodu | `me.entitlements` | Kilit metni | `entitlements_test.dart` |
| §4 Öğrenci fiyatı | 2c | `studentVerificationService` | `requestStudentCode`, `confirmStudentCode` | `/paketler` | `studentVerification` |
| §5 Ücretsiz kalan 8 madde | 2a+ | yok | yok | yok | `freeForever` (madde başına bir vaka) |
| §6 Altını çizme | 7a | `sharedHighlightService` | `createSharedHighlight` | Okuyucu, mobil | `sharedHighlights`, `underline-lock.spec` |
| §6 Alıntı defteri | 7b | `notebookService` | `notebook`, `saveNotebookEntry`, `notebookCollections`, `/api/notebook/export` | `/defterim` | `notebook` |
| §6 Alıntı görsel kartı | 7b | `shareCardPaint` | `/api/notebook/card` | `/defterim` | `notebook`, `shareCard` |
| §6 Haftalık karne | 7c | `weeklyReportService` | `weeklyReport`, `/api/reports/:token.png`, `/api/reports/unsubscribe` | `/karne/:hafta`, Ayarlar | `weeklyReport*` |
| §6 Kişisel öneri | 7d | `personalRecommendationService` | `personalRecommendations` | Keşfet, Ayarlar | `personalRecommendations` |
| §6 Hedefler | 7e | `readingGoalService` | `readingGoals`, `setReadingGoal` | Profil | `readingGoals` |
| §6 Çevrimdışı | 7f | `offlineBookService` | `offlineBook` | Mobil | `offlineBook`, `offline_reading_test.dart` |
| §6 Temalar | 7g | `User.readerAppearance` | `updateReaderAppearance` | Okuyucu, mobil | `BookReader.test`, `theme.test` |
| §7 Adlı liste ve toplamlar | 3 | `readingShelfService` | `getBookReaders`, `bookReaderTotals` | Yazar paneli | `readingShelves` |
| §7 Analiz, ön değerlendirme | 3 | `readerInsightsService`, `manuscriptReviewService` | bugünkü işlemler | Yazar paneli | `readerInsights`, `manuscriptReview` |
| §7 PDF/EPUB | 3 | `bookExportService` | `requestBookExport`, `/api/exports/:id` | Yazar paneli | `bookExport` |
| §7 Beta odası | 3 | `sessionService` | `createSession` | Odalar | `betaRoom` |
| §7 Planlı bölüm | 3 | `chapterScheduleService` | `scheduleChapter`, `cancelChapterSchedule` | Yazar paneli, mobil | `scheduledChapters` |
| §8 Oda kuralı | 6 | `sessionService`, `sessionAccessService` | `sessionAllowance` | Odalar | `sessionLimits` |
| §8 Takvim, ortak, istatistik, not, sayfa | 6 | `sessionEventService`, `sessionHostService` | 4.2'deki işlemler | Oda ayrıntısı | `sessionEvents`, `sessionCoHosts`, `sessionStats` |
| §9.1 Basılsa alırım | 4a | `printInterestService` | `setPrintInterest`, `Book.printInterest` | Kitap sayfası, mobil | `printInterest` |
| §9.2 Kuruluş, tablo, şablon | 4b | `publisherOrgService` | `publishers`, `savePriceTable`, `saveDealTemplates` | Portal, `/admin/publishers` | `publishers` |
| §9.3 Hesaplayıcı | 4c | `printEstimateService` | `estimatePrint` | Yayınevi sekmesi | `printEstimate`, `PrintCalculator.test` |
| §9.3 Talep, dosya, yazışma | 4d | `offerRequestService` | `sendOfferRequest`, `offerMessages`, `shareOfferContact` | Yayınevi sekmesi, portal | `offerRequests`, `offerPrivacy` |
| §9.4 Keşif | 5 | `publisherDiscoveryService` | `publisherDiscovery` | Portal | `publisherDiscovery` |
| §9.4 Teklif, ayar, engel | 5 | `publisherOfferService` | `sendPublisherOffer`, `respondToOffer`, `blockPublisher` | Portal, sekme, Ayarlar, mobil | `publisherOffers` |
| §9.5 Başarı payı | 5 | `successFeeService` | `reportDealSigned`, `confirmDealSigned`, `successFees` | Portal, `/admin/success-fees` | `successFees` |
| §9.6 Kontrol listesi | 5 | yok | yok | `/imza-oncesi` | `Community.test` |
| §10 Yıl sonu özeti | 9 | `yearInReviewService` | `yearInReview` | `/yilin/:year` | `yearInReview` |
| §11 Doğum tarihi | 2d | `birthDateService`, `backfillBirthDates.js` | Kayıt girdileri, `completeGoogleRegistration`, `me.birthDate` | Kayıt, Google adımı, mobil | `birthDate` |
| §11 Yayınevine kimlik gitmemesi | 4–5 | Beyaz liste | yayınevi tipleri | yok | `offerPrivacy` |
| §11 Hız sınırı ve şema bütçesi | hepsi | `rateLimit.js` | bütün yeni kök alanlar | yok | `securityControls`, `clientQueryBudget` |
| §13/8 Yerli | 8 | `roadmapService` | `roadmap`, `voteRoadmapItem` | `/yol-haritasi` | `bundle`, `roadmap` |
| §13/10 Belgeler | 10 | yok | yok | `docs/` | Bağlantı kontrolü |

## 8. Riskler

| Risk | Önlem |
| --- | --- |
| **Veri kaybı:** fonlama silinirken yayın akışı ya da kayıt kaybolur | Önce taşıma, sonra silme. Etiket ve dışa aktarma önceden. `--drop` yalnız elle, üretimde kapalı |
| **Ödeme tutarlılığı:** çift bildirim, kayıp bildirim, sıra dışı olay | Tekil olay kaydı, sunucudan sorgu, ileri giden dönem, günlük mutabakat |
| **İptal edilen karttan çekim** | İptal iyzico'ya hemen iletilir (soru E4); başarısızsa yeniden denenir ve yöneticiye görünür |
| **Yetki açığı:** özellik yalnız arayüzde gizlenir | Hak tablosu testle eşleşir; denetleyeni olmayan hak testi düşürür |
| **Okur kimliği yayınevine sızar** | Yayınevi yanıtları ayrı tiplerle ve beyaz listeyle. `offerPrivacy`, okurun kimliğini, adını ve e-postasını bütün yayınevi yanıtlarında arar |
| **Küçük sayılardan kimlik çıkarma** | 5'ten az okurda oran gösterilmez |
| **Yapay zekâ bütçesi:** ödeyen yazar bütçe bitince hizmet alamaz | Kota düşer; bütçe tavanı paket satışından önce yeniden belirlenir (soru 7) |
| **Performans:** her istekte ek sorgu, ağır keşif sıralaması | Tek sorgulu yetki, istek önbelleği, hazır sayılar tablosu |
| **Mağaza kuralları** | Mobilde fiyat, düğme, bağlantı ve “web'den al” sözü yok; test bu sözcükleri arar |
| **Kişisel veri:** okuma günlüğü ve doğum tarihi yeni veri | Kısa saklama, hesapla silme, KVKK metni hazır olmadan üretimde bayrak açılmaz |
| **1 Ocak 2000 varsayımı:** 18 yaş altı bir test kullanıcısı yetişkin sayılır | `DEFAULT` işaretliler ayrı tutulur (soru E3) |
| **Uyuyan sunucu ve kapalı SMTP** | İşler uyanınca tamamlanır. Satıştan önce sürekli açık sunucu ve e-posta sağlayıcısı gerekir. Vercel'in ücretsiz planı ticari kullanıma izin vermiyor |

## 9. Varsayımlar

- Sitede gerçek kullanıcı yok ve canlı para alınmadı. Bu yüzden GraphQL alanları geçiş süresi olmadan kaldırılır.
- Mağazada yayımlanmış mobil sürüm yok; eski mobil sürümler desteklenmez.
- Yayınevi üyeleri Betik'te ayrı `PUBLISHER` hesaplarıdır ve bir kişi tek kuruluştadır.
- Betik Yerlisi alan kişi tekil paketleri ayrıca alamaz; hepsi zaten içindedir.
- Haftalık karne 18 yaş altına kendi verisiyle açıktır.

## 10. Yasin'e sorular

### Görev metnindeki 14 soru

| # | Soru | Öneri | Neden |
| --- | --- | --- | --- |
| 1 | Abonelik bayrağı kapalıyken davranış | Bugün ücretsiz olan herkese açık; yeni ücretli özellikler yalnız yönetici ve ücretsiz paket verilenlere | Site bugünkü gibi çalışır, test kullanıcılarıyla denenir |
| 2 | Teklif almak ücretsiz mi? | Evet | Teklif yayınevinin girişimidir; ücretli olursa keşif boşalır |
| 3 | “Teklif almak istiyorum” varsayılanı | Açık; 18 yaş altında kapalı | Yayınevi zaten herkese açık kitabı görüyor, iletişim bilgisi kabul edilmeden paylaşılmıyor |
| 4 | Ev Sahibi abonesi onaydan muaf mı? Paketsize ayda bir oda? | Muaf olsun, yönetici gerekirse izni kapatabilsin. Paketsize onayla ayda bir açık oda | Parasını ödeyen kişi onay beklememeli |
| 5 | Öğrenci doğrulama | `edu.tr` adresine kod, yılda bir yenileme, bir adres tek hesapta | Belge toplamadan yapılır. Lise öğrencilerini kapsamaz |
| 6 | Yükseltme ve düşürmede kalan süre | Yerliye geçince kalan ödenmiş günlerin değeri Yerli gününe çevrilip eklenir; deneme günü değer taşımaz. Düşürme dönem sonunda olur | İade gerekmez, kullanıcı para kaybetmez |
| 7 | Ön değerlendirme kotası | 30 günde 2 yeni metin (bugün 5) | Kitap başı tavan 0,50 USD. Bugünkü 20 USD aylık bütçe en kötü durumda 20 aktif yazara yeter; satıştan önce bütçe yükselmeli |
| 8 | Eski `Book` alanları ve koleksiyonlar | Alanlar şemadan ve API'den Aşama 1'de çıkar. Veri durur; silmeyi sen dışa aktarımdan sonra elle yaparsın | Kod temizlenir, geri dönüş yolu kalır |
| 9 | PDF/EPUB paketi | `pdfkit` ve `fflate` (ikisi de MIT) | Tarayıcı istemez, Türkçe yazı tipi gömer. `puppeteer` küçük sunucu için ağır; `epub-gen-memory` eski bağımlılıklar getiriyor. Eksiği: otomatik Türkçe heceleme yok |
| 10 | Karne e-postası varsayılanı | Pakette açık, her e-postada kapatma bağlantısı | Kullanıcının satın aldığı hizmet |
| 11 | iyzico sandbox aboneliği | Bütün kod sahte sağlayıcıyla yazılır. Sandbox'ta sen tek bir doğrulama komutu çalıştırırsın. Çalışmazsa durup sorarım | Bu ortamdan iyzico'ya erişim yok, eklentinin sandbox'ta açılıp açılmadığı belgede yazmıyor |
| 12 | En az bir “masrafı yayınevi üstlenir” şablonu | Zorunlu | Betik yazarı paralı basıma iten aracı gibi görünmesin |
| 13 | Mobil kilit metni | “Bu özellik hesabında açık değil.” | Fiyat, paket adı ya da web'e yönlendirme içermediği için en güvenlisi |
| 14 | Çevrimdışı kapsamı | En çok 10 kitap, yalnız yayımlanmış bölümler; 30 günde bir bağlantı; paket bitince ya da çıkışta silinir; çevrimdışı süre puan vermez | Yeni paket istemez, puan suistimalini önler |

### Planda çıkan ek sorular

| # | Soru | Öneri | Neden |
| --- | --- | --- | --- |
| E1 | Günlük okuma kaydı ne zaman başlasın? | Aşama 2'de yazılsın, ayrı bir bayrakla (`READING_HISTORY_ENABLED`), KVKK metni hazır olunca açılsın; 14 ay saklansın | Geçmişe dönük doldurulamıyor. Geç açılırsa 2027 özeti eksik olur |
| E2 | Alıntı defteri için kimseyle paylaşılmayan kişisel çizgi olsun mu? | Evet, pakette | Bugün çizgi için en az bir arkadaş seçmek gerekiyor |
| E3 | Doğum tarihi kuralları | Bir kez düzeltilebilsin, sonrası destekle. Varsayılanlı kullanıcıdan ilk satın almada ve kişisel öneriyi açarken istensin. En küçük kayıt yaşı 13. 18 altı paket alamasın ve yayınevine talep gönderemesin | Sözleşme ve profilleme gerçek yaşa bağlı. Kesin sınır için avukat görüşü gerekir |
| E4 | İptalden sonra “yeniden başlat” nasıl işlesin? | İptal iyzico'ya hemen iletilsin. Yeniden başlatmada kart yeniden girilsin, kalan günler eklensin | İptali dönem sonuna ertelersek, sunucu uyursa iptal edilmiş karttan para çekilebilir |
| E5 | Yenileme ödemesi alınamazsa haklar ne kadar sürsün? | 3 gün, sonra kapanır | Kart sorununu düzeltmeye zaman tanır |
| E6 | Paket bitince içerik ne olsun? | Hiçbir şey silinmez. Defter okunur ve dışa aktarılır, odalar sürer, planlı bölümler yayınlanır; yeni ücretli işlem yapılamaz | Kullanıcının verisi rehin tutulmaz |
| E7 | Başarı payı kuralı | Yayınevi başına sabit tutar ya da ilk baskı değerinin yüzdesi; değeri sen girersin, girilmeden kayıt üretilmez | Belgede tutar yok, tahmin etmiyorum |
| E8 | Ana sayfadaki “Destek Al” adımı | “İlgi Topla” olsun, “Basılsa alırım”ı anlatsın | Destek sistemi kalkıyor; yalnız “Basılsın” metnini değiştirmek yetmez |
| E9 | E-postasını değiştiren kişi yeniden doğrulayabilsin mi? | Evet, kodla | Yoksa kalıcı olarak “Basılsa alırım” dışında kalır |
| E10 | Özel defter notları denetimden nasıl geçsin? | Yalnız ağır ihlal kaydedilmeden reddedilsin; not yöneticiye ve yapay zekâya gitmesin | Görev metni notun hem denetlenmesini hem yöneticiye görünmemesini istiyor |

## 11. Hukuk, KVKK ve muhasebe listesi

- `TODO(HUKUK)`: ön bilgilendirme, mesafeli satış sözleşmesi, abonelik koşulları, cayma istisnası onayı, yayınevi ortaklık sözleşmesi özeti, imza öncesi kontrol listesi, 18 yaş altı satın alma, web ve mobil yasal metindeki destek bölümünün yerine gelecek metin.
- `TODO(KVKK)`: doğum tarihi, günlük okuma kaydı, haftalık karne, kişisel öneri (profilleme), adlı okur listesi, yayınevine dosya aktarımı onayı, öğrenci doğrulama, iyzico'ya aktarılan müşteri bilgisi.
- `TODO(MUHASEBE)`: e-fatura, abonelik ve başarı payı kayıtlarının saklama süresi, bireysel müşteride kimlik numarası gerekip gerekmediği.

## 12. Denetim notları

Plan, görev metnindeki kontrol listesi ve ilk yaklaşımla karşılaştırılarak gözden geçirildi. Haklar, modeller ve testler ayrıca betikle çapraz kontrol edildi. Değişenler:

| Kontrol | Bulunan sorun | Yapılan değişiklik |
| --- | --- | --- |
| Sunucuda yetki | Temalar, rozet ve çevrimdışı okuma için sunucu denetimi yazılmamıştı | 4.2 tablosuna işlemleri eklendi; tablo teste dönüştü |
| Sunucuda yetki | Adlı okur listesi tek sorguda toplamlarla birlikteydi; kilit bütün yanıtı düşürürdü | Toplamlar ayrı ve ücretsiz sorgu oldu |
| Referans temizliği | Yalnız klasör adına bakınca yayın akışı, bildirim indeksi, Docker ayarı ve yönetici ön değerlendirme ekranı kırılıyordu | “Önce taşı” listesi (3.2) ve satır düzeyinde envanter |
| Referans temizliği | `v07_commerce_test.dart` silinecekler arasındaydı, oysa basılı kitap akışını da sınıyor | “Düzenle” oldu |
| Ödeme olayları | Taslak bildirime güveniyordu; bildirimde tutar yok ve üç denemeden sonra kesiliyor | Bildirim yalnız işaret; sunucu sorgusu ve günlük mutabakat eklendi |
| Ödeme olayları | İptal dönem sonunda iyzico'ya iletilecekti | Hemen iletiliyor, hakkı Betik sürdürüyor (E4) |
| Ödeme olayları | Deneme sonundaki ilk tahsilat için hatırlatma yoktu | 2 gün önce hatırlatma eklendi |
| Güvenlik | iyzico formu uygulama sayfasına gömülecekti; giriş belirteci aynı kökende | Ayrı sunucu sayfası ve dar CSP |
| Okur kimliği | Az okurlu kitapta bitirme oranı kişiyi ele verebilirdi | Okur analizindeki 5 okur sınırı yayınevine de uygulandı |
| Yinelenen servis | Ayrı kota, ayrı bildirim ayarı ve ayrı ilgi modeli planlanmıştı | Üçü de mevcut yapıya bağlandı |
| Yinelenen servis | Her zamanlı iş kendi döngüsünü kuruyordu | Tek `scheduler.js`; yapay zekâ kuyruğu ayrı kaldı |
| Tamlık | Altı bayrağın kapalıyken ne yaptığı, Aşama 1'in test listesi ve hız sınırları yazılmamıştı | Eklendi |
| Aşama sırası | Okuma günlüğü Aşama 7'deydi | Aşama 2'ye alındı; geriye dönük doldurulamıyor |
| Aşama sırası | Aşama 2 tek büyük parçaydı | İlk test edilebilir dilim ücretsiz paket verme oldu; ödeme beklemeden denenebiliyor |
| Aşama sırası | Betik Yerlisi üç paket bitmeden satılabilirdi | Satışı Aşama 8'e bağlandı |

Bu aşamada test, lint ya da build çalıştırılmadı; kod değişmedi.
