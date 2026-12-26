# Kaldırma envanteri: kitap desteği, ön sipariş ve basım fonlama

Ana plan: [abonelik-ve-yayinevi-plani.md](abonelik-ve-yayinevi-plani.md), 3. bölüm.

Tablo `9e12e5c` (develop) üzerinde `git grep` ile çıkarıldı; tahmin yok. Satır numaraları o sürüme aittir. “Kaldır” satırlarında dosyanın tamamı gider. “Düzenle” satırlarında yalnız belirtilen satırların çevresi değişir. “Taşı” satırlarında başka özelliklerin kullandığı parça önce yeni yerine geçer, sonra dosya silinir. “Kalsın” satırları eşleşen ama fonlama olmayan ya da bilerek korunan yerlerdir.

Aşama 1'in sonunda aynı arama yeniden koşulur. “Kalsın” listesi ve `docs/archive/` dışında sonuç kalmaması kabul ölçütüdür.

Arama dışında bırakılanlar: `Client/public`, `package-lock.json` dosyaları, `docs/security/*.json` (makine çıktısı kanıtlar) ve `Server/src/data` (basılı katalog metinleri; “destek” sözcüğü kitap tanıtımlarında geçiyor).

### Sunucu: çekirdek ve servisler

| Dosya | Karar | Satırlar | Gerekçe / yapılacak |
| --- | --- | --- | --- |
| `Server/index.js` | **Düzenle** | 25, 30, 32–33, 39, 68, 87, 91, 191, 196 | Rota, `initializePrintFunding` ve `startPrintWorker` çıkar. `Notification.createIndexes()` beklemesi koşulsuz hale gelir (bugün yalnız basım açıkken yapılıyor). |
| `Server/src/config/dockerDevelopment.js` | **Düzenle** | 15–16 | `PRINT_*` zorunluluğu çıkar. Bu yapılmazsa Docker geliştirme ortamı açılmaz. |
| `Server/src/config/environment.js` | **Düzenle** | 3, 9–10, 14 | `.env.print.local` ve yalıtılmış basım sandbox'ı çıkar; yeni özellik bayraklarının tek okuma yeri olur. |
| `Server/src/config/iyzico.js` | **Taşı** | 7–9 | → `services/payments/config.js`; `IYZICO_*` adları değişmez. |
| `Server/src/config/startup.js` | **Düzenle** | 52 | `PRINT_STORAGE_UNAVAILABLE` eşlemesi çıkar. |
| `Server/src/routes/googleAuthRoutes.js` | **Düzenle** | 72 | Yönlendirmedeki `isPremium` çıkar; Aşama 2'de doğum tarihi tamamlama adımı eklenir. |
| `Server/src/routes/printRoutes.js` | **Kaldır** | tüm dosya | `/api/print` ve `/api/payment`. Abonelik için yeni `routes/subscriptionRoutes.js` açılır. |
| `Server/src/security/rateLimit.js` | **Düzenle** | 41 | `startPrintCheckout`, `runPrintMaintenance` politikaları çıkar. |
| `Server/src/services/adminResources.js` | **Düzenle** | 51, 59 | `Transaction` kaynağı ve `isPremium` etiketi çıkar. |
| `Server/src/services/adminService.js` | **Düzenle** | 15, 96, 308, 310, 314, 317 | Bekleyen basım başvurusu ve bağış geliri sayaçları çıkar. Yerine Aşama 2 ve 5'te etkin abonelik ve açık talep sayısı gelir. |
| `Server/src/services/adminVisibility.js` | **Düzenle** | 7, 18 | Kitap arşivlemedeki kampanya engeli çıkar. |
| `Server/src/services/authorSubscriptionService.js` | **Düzenle** | 19, 65, 89 | Yalnız `campaign` olayı çıkar; zil kalır. |
| `Server/src/services/bookCatalogService.js` | **Düzenle** | 10, 12, 14, 17–21, 39, 45–46, 49, 55, 62–63, 68, 71, 78 | `funding` süzgeci, `CLOSEST_TO_TARGET` ve `_fundingRemaining` çıkar. Eski imleçler geçersiz sayılır ve liste baştan başlar. |
| `Server/src/services/bookEditLock.js` | **Kaldır** | tüm dosya | Kilidin tek nedeni kampanyaydı. `assertBookEditable` çağrıları ve `editLocked` alanı da çıkar. |
| `Server/src/services/bookFundingService.js` | **Taşı + kaldır** | 1, 3–4, 6–10, 12–17, 22, 27–29, 31–33, 39–45, 48–50 | `isPublishedDigitalBook` → `bookPublicationService.js`. Geri kalanı silinir. |
| `Server/src/services/bookService.js` | **Düzenle** | 12, 40, 137–138 | Silme engeli ve `printRevision` koşulu çıkar; `status` süzgeci kalır. |
| `Server/src/services/chapterService.js` | **Düzenle** | 9, 43 | Yalnız `digitalState` içe aktarma yolu değişir. |
| `Server/src/services/classificationService.js` | **Düzenle** | 115 | Yalnız eski `FUNDING/FUNDED` durum süzgeci ya da bağış alanı. Soru 8'in cevabına göre durum kümesi sadeleşir. |
| `Server/src/services/communityService.js` | **Düzenle** | 34 | Yalnız eski `FUNDING/FUNDED` durum süzgeci ya da bağış alanı. Soru 8'in cevabına göre durum kümesi sadeleşir. |
| `Server/src/services/manuscript/text.js` | **Düzenle** | 2, 13–14 | Kilitli basım sürümü yolu çıkar; her zaman güncel bölümler okunur. |
| `Server/src/services/manuscriptReviewService.js` | **Düzenle** | 17, 70, 88, 149 | `digitalState` içe aktarımı yeni yola geçer; `PRINT_VERSION` yalnız eski raporların etiketi olarak kalır. |
| `Server/src/services/mobileAppService.js` | **Düzenle** | 17, 42, 47 | `fundingEnabled` ve `MOBILE_FUNDING_ENABLED` çıkar. |
| `Server/src/services/moderation/chapterWarnings.js` | **Düzenle** | 6, 42 | `assertBookEditable` çağrısı çıkar. |
| `Server/src/services/moderation/classifier.js` | **Düzenle** | 10, 31, 114 | Yalnız `digitalState` içe aktarma yolu değişir. |
| `Server/src/services/notificationService.js` | **Düzenle** | 3, 6–7, 9, 11–13, 15, 17 | `resolvePrintNotificationTargets` çıkar; çağıranı `scoreService.js` düzeltilir. Eski bildirimler kitap sayfasına gider. |
| `Server/src/services/print/addressCrypto.js` | **Kaldır** | tüm dosya | Yalnız fonlama: kampanya, ödeme, iade, varlık, adres şifreleme, kuyruk, göç. |
| `Server/src/services/print/applicationService.js` | **Taşı + kaldır** | 8–9, 12–15, 25–27, 38, 70, 74, 78, 103, 116, 121–122, 124, 127, 130, 140, 142, 146–147, 156, 158, 165, 192, 194, 196, 203, 206, 211, 214, 218, 220–222 | `digitalState`, `writingState`, `updateDigitalStatus` → `services/bookPublicationService.js`; `setInterest` → `services/printInterestService.js` (Aşama 4). Başvuru, tarife ve sürüm kodu silinir. |
| `Server/src/services/print/assetService.js` | **Kaldır** | tüm dosya | Yalnız fonlama: kampanya, ödeme, iade, varlık, adres şifreleme, kuyruk, göç. |
| `Server/src/services/print/campaignService.js` | **Kaldır** | tüm dosya | Yalnız fonlama: kampanya, ödeme, iade, varlık, adres şifreleme, kuyruk, göç. |
| `Server/src/services/print/common.js` | **Taşı + kaldır** | 5, 7–8, 26–28, 31, 34, 36, 38, 40, 42, 45, 47, 49, 52, 54, 56, 58 | `fail`, `id`, `int`, `text`, `hash`, `transact`, `page` → `utils/serviceGuards.js`. `initializePrintFunding`, `assertPrintSystem` silinir. |
| `Server/src/services/print/iyzicoProvider.js` | **Taşı + ayıkla** | 3–4, 8, 10–11, 16–18, 20, 23, 29, 31, 33, 43–44, 48, 50, 53, 55, 57–58, 61, 64, 70, 72–73, 79, 81–84, 86, 89–90, 92–93, 97–98, 100, 102, 105–107, 115, 119, 122–123, 129–130, 135–136, 143–146, 149 | `iyzicoRequest`, `verifyIyzicoSignature`, `validCheckoutUrl` → `services/payments/iyzicoClient.js`. Tek seferlik ödeme, iade ve adres kısımları silinir. |
| `Server/src/services/print/migration.js` | **Kaldır** | tüm dosya | Yalnız fonlama: kampanya, ödeme, iade, varlık, adres şifreleme, kuyruk, göç. |
| `Server/src/services/print/paymentConfig.js` | **Taşı + ayıkla** | 2–3, 5–6, 11–15, 19 | `iyzicoSandboxConfigured` → `services/payments/config.js`. `PRINT_*` okuması silinir. |
| `Server/src/services/print/paymentProvider.js` | **Taşı + ayıkla** | 2, 4–5, 8–9, 32, 34, 58, 64 | Sağlayıcı seçimi ve sahte sağlayıcı deseni → `services/payments/index.js` ve `fakeProvider.js`. `SandboxCharge` bağımlılığı silinir. |
| `Server/src/services/print/paymentService.js` | **Kaldır** | tüm dosya | Yalnız fonlama: kampanya, ödeme, iade, varlık, adres şifreleme, kuyruk, göç. |
| `Server/src/services/print/worker.js` | **Kaldır** | tüm dosya | Yalnız fonlama: kampanya, ödeme, iade, varlık, adres şifreleme, kuyruk, göç. |
| `Server/src/services/publisherService.js` | **Düzenle** | 5, 19–20, 23, 28, 41–42, 45–46, 48–52, 57–58, 68–72 | Kampanya birleşimi çıkar, Aşama 5'te `publisherDiscoveryService` yerini alır. |
| `Server/src/services/recommendationService.js` | **Düzenle** | 105 | Yalnız eski `FUNDING/FUNDED` durum süzgeci ya da bağış alanı. Soru 8'in cevabına göre durum kümesi sadeleşir. |
| `Server/src/services/scoreService.js` | **Düzenle** | 5, 122 | `resolvePrintNotificationTargets` çağrısı çıkar. |
| `Server/src/services/socialShareService.js` | **Düzenle** | 20 | Yalnız eski `FUNDING/FUNDED` durum süzgeci ya da bağış alanı. Soru 8'in cevabına göre durum kümesi sadeleşir. |
| `Server/src/services/transactionService.js` | **Kaldır** | tüm dosya | Eski bağış işlemleri. |
| `Server/src/utils/isolatedPrintSandbox.js` | **Kaldır** | tüm dosya | Yalnız basım sandbox'ı. |

### Sunucu: GraphQL

| Dosya | Karar | Satırlar | Gerekçe / yapılacak |
| --- | --- | --- | --- |
| `Server/src/graphql/loaders.js` | **Düzenle** | 11, 34 | `bookCampaigns` yükleyicisi çıkar. |
| `Server/src/graphql/resolvers/book.js` | **Düzenle** | 11, 13–14, 61, 112, 121–122, 125–127, 150–151 | Fonlama alanı, içe aktarma ya da kilit çağrısı çıkar. |
| `Server/src/graphql/resolvers/chapter.js` | **Düzenle** | 9, 13, 53, 70, 92, 113 | Fonlama alanı, içe aktarma ya da kilit çağrısı çıkar. |
| `Server/src/graphql/resolvers/classification.js` | **Düzenle** | 4, 15 | Fonlama alanı, içe aktarma ya da kilit çağrısı çıkar. |
| `Server/src/graphql/resolvers/index.js` | **Düzenle** | 18, 49 | Fonlama alanı, içe aktarma ya da kilit çağrısı çıkar. |
| `Server/src/graphql/resolvers/printFunding.js` | **Kaldır** | tüm dosya | `Book.digitalStatus` ve `Book.writingStatus` önce `book.graphql` ve `resolvers/book.js` içine taşınır. |
| `Server/src/graphql/resolvers/transaction.js` | **Kaldır** | tüm dosya | `Book.digitalStatus` ve `Book.writingStatus` önce `book.graphql` ve `resolvers/book.js` içine taşınır. |
| `Server/src/graphql/resolvers/user.js` | **Düzenle** | 3, 236 | `isPremium`, `donations`, `transactions` çıkar. |
| `Server/src/graphql/typedefs/admin.graphql` | **Düzenle** | 25 | Fonlama ve bağış sayaçları çıkar. |
| `Server/src/graphql/typedefs/authorSubscription.graphql` | **Düzenle** | 14, 30 | `campaign` olayı çıkar. |
| `Server/src/graphql/typedefs/book.graphql` | **Düzenle** | 28–29, 74–77, 87–89 | Fonlama alanı, içe aktarma ya da kilit çağrısı çıkar. |
| `Server/src/graphql/typedefs/bookFunding.graphql` | **Kaldır** | tüm dosya | `Book.digitalStatus` ve `Book.writingStatus` önce `book.graphql` ve `resolvers/book.js` içine taşınır. |
| `Server/src/graphql/typedefs/catalog.graphql` | **Düzenle** | 1–2, 5 | Fonlama alanı, içe aktarma ya da kilit çağrısı çıkar. |
| `Server/src/graphql/typedefs/manuscriptReview.graphql` | **Kalsın** | 2 | `PRINT_VERSION` eski rapor kayıtları için kalır. |
| `Server/src/graphql/typedefs/mobileApp.graphql` | **Düzenle** | 11 | `fundingEnabled` çıkar. |
| `Server/src/graphql/typedefs/printFunding.graphql` | **Kaldır** | tüm dosya | `Book.digitalStatus` ve `Book.writingStatus` önce `book.graphql` ve `resolvers/book.js` içine taşınır. |
| `Server/src/graphql/typedefs/publisher.graphql` | **Düzenle** | 1, 4, 25, 37 | Kampanya tipleri çıkar. |
| `Server/src/graphql/typedefs/transaction.graphql` | **Kaldır** | tüm dosya | `Book.digitalStatus` ve `Book.writingStatus` önce `book.graphql` ve `resolvers/book.js` içine taşınır. |
| `Server/src/graphql/typedefs/user.graphql` | **Düzenle** | 147 | `isPremium`, `donations`, `transactions` çıkar. |

### Sunucu: modeller

| Dosya | Karar | Satırlar | Gerekçe / yapılacak |
| --- | --- | --- | --- |
| `Server/src/models/authorSubscription.js` | **Düzenle** | 12 | `campaign` ya da `isPremium` alanı çıkar. |
| `Server/src/models/book.js` | **Düzenle** | 67, 74–75, 81–84 | Alanlar API'den çıkar; şema ve veri için Soru 8. |
| `Server/src/models/iyzicoCheckout.js` | **Kaldır** | tüm dosya | Koleksiyon kodla silinmez; arşiv betiğine girer. |
| `Server/src/models/manuscriptReview.js` | **Kalsın** | 12 | `versionId` eski kayıtlar için kalır. |
| `Server/src/models/notification.js` | **Düzenle** | 8 | Üç eski tür yeni kayıtta kullanılmaz, enum'da kalır; yoksa eski bildirimi okundu yapmak doğrulamada düşer. |
| `Server/src/models/printFunding.js` | **Taşı + kaldır** | 21, 23, 25, 27, 30, 32–37, 39, 42–43, 45, 49–50, 52–54, 56–57, 59–60, 62–63, 66, 69, 71–72, 74, 78, 81 | `PrintInterest` → `models/printInterest.js` (koleksiyon adı ve kayıtlar korunur). Diğer 16 model silinir. |
| `Server/src/models/transaction.js` | **Kaldır** | tüm dosya | Koleksiyon kodla silinmez; arşiv betiğine girer. |
| `Server/src/models/user.js` | **Düzenle** | 95 | `campaign` ya da `isPremium` alanı çıkar. |

### Sunucu: betikler ve ayarlar

| Dosya | Karar | Satırlar | Gerekçe / yapılacak |
| --- | --- | --- | --- |
| `Server/.env.example` | **Düzenle** | 13–15, 47, 51 | `PRINT_*`, `MOBILE_FUNDING_ENABLED` ve `sandbox:print*` çıkar. |
| `Server/.env.print.example` | **Kaldır** | tüm dosya | `IYZICO_*` satırları `.env.example` içine geçer. |
| `Server/package.json` | **Düzenle** | 12–13 | `PRINT_*`, `MOBILE_FUNDING_ENABLED` ve `sandbox:print*` çıkar. |
| `Server/src/scripts/doctor.js` | **Düzenle** | 6, 24, 42 | Fonlama kontrolü ya da örneği çıkar. |
| `Server/src/scripts/migratePrintFunding.js` | **Kaldır** | tüm dosya | Yalnız basım sandbox'ı ve göçü. `samplePdf` da gider; geliştirme PDF örnekleri gereksizleşir. |
| `Server/src/scripts/printSandboxSupport.js` | **Kaldır** | tüm dosya | Yalnız basım sandbox'ı ve göçü. `samplePdf` da gider; geliştirme PDF örnekleri gereksizleşir. |
| `Server/src/scripts/seedDemoContent.js` | **Düzenle** | 8 | Fonlama kontrolü ya da örneği çıkar. |
| `Server/src/scripts/seedDevelopment.js` | **Düzenle** | 81–84, 86, 95, 98 | Tarife ve örnek PDF üretimi çıkar. |
| `Server/src/scripts/startPrintSandbox.js` | **Kaldır** | tüm dosya | Yalnız basım sandbox'ı ve göçü. `samplePdf` da gider; geliştirme PDF örnekleri gereksizleşir. |
| `Server/src/scripts/verifyDevelopment.js` | **Düzenle** | 8, 24 | Fonlama kontrolü ya da örneği çıkar. |
| `Server/src/scripts/verifyPrintSandboxFlow.js` | **Kaldır** | tüm dosya | Yalnız basım sandbox'ı ve göçü. `samplePdf` da gider; geliştirme PDF örnekleri gereksizleşir. |

### Sunucu testleri

| Dosya | Karar | Satırlar | Gerekçe / yapılacak |
| --- | --- | --- | --- |
| `Server/tests/adminManagement.test.js` | **Düzenle** | 19, 124, 268–269 | Fonlama değişkeni ya da beklentisi çıkar; geri kalan testler aynen koşar. |
| `Server/tests/authorBell.test.js` | **Düzenle** | 10, 27, 34, 56, 59, 72, 78, 115, 117–119, 125, 127–129 | İçe aktarma yolu ve kampanya beklentisi güncellenir, test sayısı korunur. |
| `Server/tests/bookFundingCatalog.test.js` | **Kaldır** | tüm dosya | Kaldırılan özelliğin kendi testi. İmza doğrulama vakaları `tests/payments.test.js` içine, durum geçişi vakaları `bookPublication.test.js` içine taşınır. |
| `Server/tests/bookPublication.test.js` | **Düzenle** | 6, 17 | İçe aktarma yolu ve kampanya beklentisi güncellenir, test sayısı korunur. |
| `Server/tests/developmentRegistration.test.js` | **Düzenle** | 12 | Fonlama değişkeni ya da beklentisi çıkar; geri kalan testler aynen koşar. |
| `Server/tests/dockerDevelopment.test.js` | **Düzenle** | 5, 31 | Fonlama değişkeni ya da beklentisi çıkar; geri kalan testler aynen koşar. |
| `Server/tests/dockerDevelopmentMail.test.js` | **Düzenle** | 11 | Fonlama değişkeni ya da beklentisi çıkar; geri kalan testler aynen koşar. |
| `Server/tests/httpCallbacks.test.js` | **Düzenle** | 9, 17, 39, 97 | Fonlama değişkeni ya da beklentisi çıkar; geri kalan testler aynen koşar. |
| `Server/tests/iyzicoFunding.test.js` | **Kaldır** | tüm dosya | Kaldırılan özelliğin kendi testi. İmza doğrulama vakaları `tests/payments.test.js` içine, durum geçişi vakaları `bookPublication.test.js` içine taşınır. |
| `Server/tests/legacyTransactions.test.js` | **Kaldır** | tüm dosya | Kaldırılan özelliğin kendi testi. İmza doğrulama vakaları `tests/payments.test.js` içine, durum geçişi vakaları `bookPublication.test.js` içine taşınır. |
| `Server/tests/manuscriptReview.test.js` | **Düzenle** | 16, 160–162 | İçe aktarma yolu ve kampanya beklentisi güncellenir, test sayısı korunur. |
| `Server/tests/mobileAppConfig.test.js` | **Düzenle** | 8, 10–13, 40, 43, 48, 50 | Fonlama değişkeni ya da beklentisi çıkar; geri kalan testler aynen koşar. |
| `Server/tests/notificationTargets.test.js` | **Düzenle** | 4, 11–14, 16–17, 19, 23 | Fonlama değişkeni ya da beklentisi çıkar; geri kalan testler aynen koşar. |
| `Server/tests/printFunding.test.js` | **Kaldır** | tüm dosya | Kaldırılan özelliğin kendi testi. İmza doğrulama vakaları `tests/payments.test.js` içine, durum geçişi vakaları `bookPublication.test.js` içine taşınır. |
| `Server/tests/publisherPortal.test.js` | **Düzenle** | 8, 21–22, 30, 45–46, 49, 90–100, 103–106, 109–112, 132, 149 | Fonlama değişkeni ya da beklentisi çıkar; geri kalan testler aynen koşar. |
| `Server/tests/resolvers/userResolvers.test.js` | **Düzenle** | 38 | Fonlama değişkeni ya da beklentisi çıkar; geri kalan testler aynen koşar. |
| `Server/tests/secondRoundFeedback.test.js` | **Düzenle** | 11, 13, 26, 64–71, 76, 81, 85, 92 | Fonlama değişkeni ya da beklentisi çıkar; geri kalan testler aynen koşar. |
| `Server/tests/securityStartup.test.js` | **Düzenle** | 20, 24, 61, 87–88 | Fonlama değişkeni ya da beklentisi çıkar; geri kalan testler aynen koşar. |
| `Server/tests/sessionAccess.test.js` | **Düzenle** | 37, 56, 128 | Fonlama değişkeni ya da beklentisi çıkar; geri kalan testler aynen koşar. |
| `Server/tests/startupConfiguration.test.js` | **Düzenle** | 5, 63 | Fonlama değişkeni ya da beklentisi çıkar; geri kalan testler aynen koşar. |

### Web: sayfa ve bileşenler

| Dosya | Karar | Satırlar | Gerekçe / yapılacak |
| --- | --- | --- | --- |
| `Client/src/App.js` | **Düzenle** | 60–62, 64–66, 192, 194, 210–212, 244, 247 | Rotalar ve lazy içe aktarmalar çıkar; eski adresler 3.4'e göre davranır. |
| `Client/src/components/Admin/AdminLayout.jsx` | **Düzenle** | 26–27, 50 | Menü, sayaç ya da bağlantı çıkar. Basılı katalog ekranının işlevine dokunulmaz. |
| `Client/src/components/Auth/AuthQuotePanel/index.jsx` | **Düzenle** | 32 | Destek bağlantısı ya da metni çıkar. |
| `Client/src/components/Books/BackersSection/BackersSection.css` | **Kaldır** | tüm dosya | Yalnız fonlama bileşeni. |
| `Client/src/components/Books/BackersSection/index.jsx` | **Kaldır** | tüm dosya | Yalnız fonlama bileşeni. |
| `Client/src/components/Books/BookCard/BookCard.css` | **Düzenle** | 29, 52–64 | Destek barı çıkar, kart düzeni sadeleşir. |
| `Client/src/components/Books/BookCard/BookFundingProgress.jsx` | **Kaldır** | tüm dosya | Yalnız fonlama bileşeni. |
| `Client/src/components/Books/BookCard/index.jsx` | **Düzenle** | 28, 166 | Destek barı çıkar, kart düzeni sadeleşir. |
| `Client/src/components/Books/CostCalculatorModal/index.jsx` | **Kaldır** | tüm dosya | Yalnız fonlama bileşeni. |
| `Client/src/components/Books/HiddenChapterNotice.jsx` | **Düzenle** | 11 | Destek bağlantısı ya da metni çıkar. |
| `Client/src/components/Feed/FeedFilters/FeedFilters.css` | **Düzenle** | 95 | “Destek durumu”, `closestToTarget` ve ilgili alanlar çıkar; eski kayıtlı seçim varsayılana döner. |
| `Client/src/components/Feed/FeedFilters/index.jsx` | **Düzenle** | 20, 25, 27, 45, 60 | “Destek durumu”, `closestToTarget` ve ilgili alanlar çıkar; eski kayıtlı seçim varsayılana döner. |
| `Client/src/components/Follow/AuthorBell/AuthorBellEditor.jsx` | **Düzenle** | 49–50 | Destek bağlantısı ya da metni çıkar. |
| `Client/src/components/Follow/AuthorBell/AuthorBellList.jsx` | **Düzenle** | 14 | Destek bağlantısı ya da metni çıkar. |
| `Client/src/components/Follow/AuthorBell/index.jsx` | **Düzenle** | 11 | Destek bağlantısı ya da metni çıkar. |
| `Client/src/components/Landing/CampaignShowcase/CampaignShowcase.css` | **Kaldır** | tüm dosya | Yalnız fonlama bileşeni. |
| `Client/src/components/Landing/CampaignShowcase/index.jsx` | **Kaldır** | tüm dosya | Yalnız fonlama bileşeni. |
| `Client/src/components/Landing/HowItWorksStory/StoryScene.jsx` | **Düzenle** | 187 | Kampanya vitrini ve destek metinleri çıkar. |
| `Client/src/components/Landing/HowItWorksStory/steps.js` | **Düzenle** | 1, 5 | “Basılsın” kalır, metni değişir. “Destek Al” adımı için ek soru E8. |
| `Client/src/components/ManuscriptReview/AdminManuscriptReview.jsx` | **Taşı** | 19, 21, 37 | Bugün basım başvurusu ekranında açılıyor. Aşama 1'de yönetim › Kitaplar satırına bağlanır; yoksa erişilemez kalır. |
| `Client/src/components/ManuscriptReview/index.jsx` | **Düzenle** | 51 | Basım başvurusu bağlantısı ve ortak stil adı güncellenir. |
| `Client/src/components/Navigation/Footer/index.jsx` | **Düzenle** | 85 | Destek bağlantısı ya da metni çıkar. |
| `Client/src/components/Navigation/MobileMenu/index.jsx` | **Düzenle** | 145 | Destek bağlantısı ya da metni çıkar. |
| `Client/src/components/PersonalFoxes/FoxDecorations.jsx` | **Düzenle** | 17 | Destek bağlantısı ya da metni çıkar. |
| `Client/src/components/PrintFunding/ApplicationDetails.jsx` | **Kaldır** | tüm dosya | Yalnız fonlama bileşeni. |
| `Client/src/components/PrintFunding/BookFundingPanel.jsx` | **Kaldır** | tüm dosya | Yalnız fonlama bileşeni. |
| `Client/src/components/PrintFunding/PaymentCard.jsx` | **Kaldır** | tüm dosya | Yalnız fonlama bileşeni. |
| `Client/src/components/PrintFunding/PrintLink.jsx` | **Kaldır** | tüm dosya | Yalnız fonlama bileşeni. |
| `Client/src/components/PrintFunding/printFunding.css` | **Taşı + kaldır** | 2–7, 31, 36, 47, 58, 65–66, 68–70, 75–77, 82–84, 95–97, 105–107, 110, 122–123, 139–140, 142 | `print-form`, `print-grid`, `print-muted` kurallarını Ön Değerlendirme de kullanıyor; genel adla taşınır, gerisi silinir. |
| `Client/src/components/PrintFunding/shared.jsx` | **Taşı + kaldır** | 5, 21, 23, 25, 42, 50, 62, 69–71, 75, 84 | `money`, `toMinor` → `utils/money.js`; `Feedback`, `Pager` → `components/UI`. Gerisi silinir. |
| `Client/src/context/FiltersContext/index.jsx` | **Düzenle** | 9, 20–21 | “Destek durumu”, `closestToTarget` ve ilgili alanlar çıkar; eski kayıtlı seçim varsayılana döner. |
| `Client/src/hooks/useBookFeed.js` | **Düzenle** | 5, 17, 20, 28 | “Destek durumu”, `closestToTarget` ve ilgili alanlar çıkar; eski kayıtlı seçim varsayılana döner. |
| `Client/src/hooks/useRecommendations.js` | **Düzenle** | 5, 9, 14 | “Destek durumu”, `closestToTarget` ve ilgili alanlar çıkar; eski kayıtlı seçim varsayılana döner. |
| `Client/src/pages/Admin/Dashboard/Overview.jsx` | **Düzenle** | 52–53 | Menü, sayaç ya da bağlantı çıkar. Basılı katalog ekranının işlevine dokunulmaz. |
| `Client/src/pages/Admin/PrintFunding/index.jsx` | **Kaldır** | tüm dosya | Ekranın kendisi kaldırılıyor. Abonelik dönüşü için yeni `/abonelik/sonuc` sayfası yazılır; eski `PaymentSuccess` zaten destek geçmişini açıyor. |
| `Client/src/pages/Admin/PrintedBooks/index.jsx` | **Düzenle** | 74 | Menü, sayaç ya da bağlantı çıkar. Basılı katalog ekranının işlevine dokunulmaz. |
| `Client/src/pages/Admin/Transactions/index.jsx` | **Kaldır** | tüm dosya | Ekranın kendisi kaldırılıyor. Abonelik dönüşü için yeni `/abonelik/sonuc` sayfası yazılır; eski `PaymentSuccess` zaten destek geçmişini açıyor. |
| `Client/src/pages/BookDashboard/index.jsx` | **Düzenle** | 149–151, 235–236, 243, 341, 411, 496, 517–519, 523, 526, 531–535 | “Destek Fonu” düğmesi ve kampanya kilidi çıkar. “Yazımı tamamlandı” işlemi kendi düğmesine kavuşur. |
| `Client/src/pages/BookDetail/BookDetail.css` | **Düzenle** | 75, 97–98, 106, 398–402 | Destek düğmesi, panel, kilit metni ve `print-*` stilleri çıkar; Aşama 4'te “Basılsa alırım” gelir. |
| `Client/src/pages/BookDetail/index.jsx` | **Düzenle** | 49, 185, 319, 378–379, 434–435, 438–440, 467 | Destek düğmesi, panel, kilit metni ve `print-*` stilleri çıkar; Aşama 4'te “Basılsa alırım” gelir. |
| `Client/src/pages/Community/index.jsx` | **Düzenle** | 59 | Yasal metindeki destek bölümü kaldırılır, yerine sürümlü `TODO(HUKUK)` yer tutucusu gelir. |
| `Client/src/pages/Community/legalDocuments.js` | **Düzenle** | 12, 25, 28 | Yasal metindeki destek bölümü kaldırılır, yerine sürümlü `TODO(HUKUK)` yer tutucusu gelir. |
| `Client/src/pages/DonationPage/index.jsx` | **Kaldır** | tüm dosya | Ekranın kendisi kaldırılıyor. Abonelik dönüşü için yeni `/abonelik/sonuc` sayfası yazılır; eski `PaymentSuccess` zaten destek geçmişini açıyor. |
| `Client/src/pages/Feed/index.jsx` | **Düzenle** | 111–112, 152 | “Destek durumu”, `closestToTarget` ve ilgili alanlar çıkar; eski kayıtlı seçim varsayılana döner. |
| `Client/src/pages/FundingHistory/FundingHistory.css` | **Kaldır** | tüm dosya | Ekranın kendisi kaldırılıyor. Abonelik dönüşü için yeni `/abonelik/sonuc` sayfası yazılır; eski `PaymentSuccess` zaten destek geçmişini açıyor. |
| `Client/src/pages/FundingHistory/index.jsx` | **Kaldır** | tüm dosya | Ekranın kendisi kaldırılıyor. Abonelik dönüşü için yeni `/abonelik/sonuc` sayfası yazılır; eski `PaymentSuccess` zaten destek geçmişini açıyor. |
| `Client/src/pages/Landing/index.jsx` | **Düzenle** | 5, 14, 32 | Kampanya vitrini ve destek metinleri çıkar. |
| `Client/src/pages/PaymentResult/PaymentFailure.jsx` | **Kaldır** | tüm dosya | Ekranın kendisi kaldırılıyor. Abonelik dönüşü için yeni `/abonelik/sonuc` sayfası yazılır; eski `PaymentSuccess` zaten destek geçmişini açıyor. |
| `Client/src/pages/PaymentResult/PaymentResult.css` | **Kaldır** | tüm dosya | Ekranın kendisi kaldırılıyor. Abonelik dönüşü için yeni `/abonelik/sonuc` sayfası yazılır; eski `PaymentSuccess` zaten destek geçmişini açıyor. |
| `Client/src/pages/PaymentResult/PaymentSuccess.jsx` | **Kaldır** | tüm dosya | Ekranın kendisi kaldırılıyor. Abonelik dönüşü için yeni `/abonelik/sonuc` sayfası yazılır; eski `PaymentSuccess` zaten destek geçmişini açıyor. |
| `Client/src/pages/PrintApplication/index.jsx` | **Kaldır** | tüm dosya | Ekranın kendisi kaldırılıyor. Abonelik dönüşü için yeni `/abonelik/sonuc` sayfası yazılır; eski `PaymentSuccess` zaten destek geçmişini açıyor. |
| `Client/src/pages/PrintCheckout/PrintCheckout.css` | **Kaldır** | tüm dosya | Ekranın kendisi kaldırılıyor. Abonelik dönüşü için yeni `/abonelik/sonuc` sayfası yazılır; eski `PaymentSuccess` zaten destek geçmişini açıyor. |
| `Client/src/pages/PrintCheckout/index.jsx` | **Kaldır** | tüm dosya | Ekranın kendisi kaldırılıyor. Abonelik dönüşü için yeni `/abonelik/sonuc` sayfası yazılır; eski `PaymentSuccess` zaten destek geçmişini açıyor. |
| `Client/src/pages/PublisherPortal/PublisherPortal.css` | **Düzenle** | 26–27, 29–30, 61–62, 64–65 | Kampanya özeti ve “Destek durumu” süzgeci çıkar; Aşama 5'te keşif gelir. |
| `Client/src/pages/PublisherPortal/index.jsx` | **Düzenle** | 6, 12, 17–24, 26–28, 34, 58–59, 65, 68–69, 71–72, 80 | Kampanya özeti ve “Destek durumu” süzgeci çıkar; Aşama 5'te keşif gelir. |
| `Client/src/pages/UserProfilePage/ProfileCard.jsx` | **Düzenle** | 114 | Destek bağlantısı ya da metni çıkar. |

### Web: GraphQL ve yardımcılar

| Dosya | Karar | Satırlar | Gerekçe / yapılacak |
| --- | --- | --- | --- |
| `Client/src/graphql/admin.js` | **Düzenle** | 43 | Fonlama alanları ve işlemleri sorgudan çıkar. |
| `Client/src/graphql/authorSubscription.js` | **Düzenle** | 5 | Fonlama alanları ve işlemleri sorgudan çıkar. |
| `Client/src/graphql/mutations/book.js` | **Düzenle** | 61–62, 67–68, 76–79 | Fonlama alanları ve işlemleri sorgudan çıkar. |
| `Client/src/graphql/mutations/transaction.js` | **Kaldır** | tüm dosya | Kaldırılan işlemler. |
| `Client/src/graphql/printFunding.js` | **Kaldır** | tüm dosya | Kaldırılan işlemler. |
| `Client/src/graphql/publisher.js` | **Düzenle** | 4–5, 9 | Fonlama alanları ve işlemleri sorgudan çıkar. |
| `Client/src/graphql/queries/book.js` | **Düzenle** | 5–7, 15, 23–24, 30–31, 49, 57, 60, 110–112, 179–181, 185, 220–221 | Fonlama alanları ve işlemleri sorgudan çıkar. |
| `Client/src/graphql/queries/bookFollow.js` | **Düzenle** | 4, 14, 17 | Fonlama alanları ve işlemleri sorgudan çıkar. |
| `Client/src/graphql/queries/transaction.js` | **Kaldır** | tüm dosya | Kaldırılan işlemler. |
| `Client/src/graphql/queries/user.js` | **Düzenle** | 3, 13, 15 | Fonlama alanları ve işlemleri sorgudan çıkar. |
| `Client/src/utils/admin.js` | **Düzenle** | 7 | Fonlama durumu, hedefi ya da metni çıkar. |
| `Client/src/utils/bookStatus.js` | **Düzenle** | 2–4, 9–10 | Fonlama durumu, hedefi ya da metni çıkar. |
| `Client/src/utils/notificationTarget.js` | **Düzenle** | 20, 36–37 | Fonlama durumu, hedefi ya da metni çıkar. |
| `Client/src/utils/publicationConfirmations.js` | **Düzenle** | 15–16 | Fonlama durumu, hedefi ya da metni çıkar. |
| `Client/src/utils/registrationIntent.js` | **Düzenle** | 15 | Fonlama durumu, hedefi ya da metni çıkar. |

### Web testleri ve Playwright

| Dosya | Karar | Satırlar | Gerekçe / yapılacak |
| --- | --- | --- | --- |
| `Client/e2e/book-panels.spec.cjs` | **Düzenle** | 6, 8 | Sahte verideki fonlama alanları çıkar. |
| `Client/e2e/book-reader.spec.cjs` | **Düzenle** | 27, 56, 77, 227, 234–235, 237, 239, 245 | Sahte verideki fonlama alanları çıkar. |
| `Client/e2e/compact-counts.spec.cjs` | **Düzenle** | 12, 42, 44 | Sahte verideki fonlama alanları çıkar. |
| `Client/e2e/funding-discovery.spec.cjs` | **Kaldır** | tüm dosya | Kaldırılan ekranların testi. |
| `Client/e2e/funding-navigation.spec.cjs` | **Kaldır** | tüm dosya | Kaldırılan ekranların testi. |
| `Client/e2e/moderation.spec.cjs` | **Düzenle** | 16, 18 | Sahte verideki fonlama alanları çıkar. |
| `Client/e2e/publisher-portal.spec.cjs` | **Düzenle** | 9–10, 34, 60–61 | Sahte verideki fonlama alanları çıkar. |
| `Client/src/components/Books/BookCard/BookCard.test.jsx` | **Düzenle** | 11, 49, 64–65, 74–75, 80–82, 88, 94–95, 100, 105, 109 | Fonlama beklentisi ya da örnek alanı çıkar; geri kalan vakalar korunur. |
| `Client/src/components/Books/Classification/WarningSuggestions.test.jsx` | **Düzenle** | 25, 27 | Fonlama beklentisi ya da örnek alanı çıkar; geri kalan vakalar korunur. |
| `Client/src/components/Feed/FeedFilters/FeedFilters.test.jsx` | **Düzenle** | 18, 20, 22 | Fonlama beklentisi ya da örnek alanı çıkar; geri kalan vakalar korunur. |
| `Client/src/components/Follow/AuthorBell/AuthorBell.test.jsx` | **Düzenle** | 17, 83, 97, 100 | Fonlama beklentisi ya da örnek alanı çıkar; geri kalan vakalar korunur. |
| `Client/src/components/Landing/HowItWorksStory/HowItWorksStory.test.jsx` | **Düzenle** | 17 | Fonlama beklentisi ya da örnek alanı çıkar; geri kalan vakalar korunur. |
| `Client/src/components/Navigation/NavigationBar/NavigationBar.test.jsx` | **Düzenle** | 41, 44 | Fonlama beklentisi ya da örnek alanı çıkar; geri kalan vakalar korunur. |
| `Client/src/components/Notification/NotificationBell/NotificationBell.test.jsx` | **Düzenle** | 78–79 | Fonlama beklentisi ya da örnek alanı çıkar; geri kalan vakalar korunur. |
| `Client/src/components/PersonalFoxes/PersonalFoxes.test.jsx` | **Düzenle** | 102 | Fonlama beklentisi ya da örnek alanı çıkar; geri kalan vakalar korunur. |
| `Client/src/components/PrintFunding/PrintFunding.test.jsx` | **Kaldır** | tüm dosya | Kaldırılan bileşenlerin testi. |
| `Client/src/components/PrintFunding/PrintReview.test.jsx` | **Kaldır** | tüm dosya | Kaldırılan bileşenlerin testi. |
| `Client/src/context/FiltersContext/FiltersContext.test.jsx` | **Düzenle** | 8–10, 17, 19, 24 | Fonlama beklentisi ya da örnek alanı çıkar; geri kalan vakalar korunur. |
| `Client/src/context/Preferences.test.jsx` | **Düzenle** | 55 | Fonlama beklentisi ya da örnek alanı çıkar; geri kalan vakalar korunur. |
| `Client/src/hooks/useBookFeed.test.jsx` | **Düzenle** | 11, 91–93, 103–106, 109 | Fonlama beklentisi ya da örnek alanı çıkar; geri kalan vakalar korunur. |
| `Client/src/pages/Admin/Dashboard/Dashboard.test.jsx` | **Düzenle** | 13, 36, 40 | Fonlama beklentisi ya da örnek alanı çıkar; geri kalan vakalar korunur. |
| `Client/src/pages/BookDashboard/BookDashboard.test.jsx` | **Düzenle** | 54, 219–220, 228–229, 232, 235, 315, 318–319 | Fonlama beklentisi ya da örnek alanı çıkar; geri kalan vakalar korunur. |
| `Client/src/pages/BookDetail/BookDetail.test.jsx` | **Düzenle** | 19, 117, 133–134, 238 | Fonlama beklentisi ya da örnek alanı çıkar; geri kalan vakalar korunur. |
| `Client/src/pages/BookReader/BookReader.test.jsx` | **Düzenle** | 214 | Fonlama beklentisi ya da örnek alanı çıkar; geri kalan vakalar korunur. |
| `Client/src/pages/Feed/BookSearch.test.jsx` | **Düzenle** | 24 | Fonlama beklentisi ya da örnek alanı çıkar; geri kalan vakalar korunur. |
| `Client/src/pages/Landing/Landing.test.jsx` | **Düzenle** | 14, 23 | Fonlama beklentisi ya da örnek alanı çıkar; geri kalan vakalar korunur. |
| `Client/src/pages/PublisherPortal/PublisherPortal.test.jsx` | **Düzenle** | 9–11, 16, 28, 30, 37, 42, 59–60 | Fonlama beklentisi ya da örnek alanı çıkar; geri kalan vakalar korunur. |
| `Client/src/pages/SessionsPage/SessionsPage.test.jsx` | **Düzenle** | 78 | Fonlama beklentisi ya da örnek alanı çıkar; geri kalan vakalar korunur. |
| `Client/src/pages/UserProfilePage/UserProfile.test.jsx` | **Düzenle** | 159, 161, 166, 169 | Fonlama beklentisi ya da örnek alanı çıkar; geri kalan vakalar korunur. |
| `Client/src/utils/bookStatus.test.js` | **Düzenle** | 3, 6 | Fonlama beklentisi ya da örnek alanı çıkar; geri kalan vakalar korunur. |

### Mobil: kod

| Dosya | Karar | Satırlar | Gerekçe / yapılacak |
| --- | --- | --- | --- |
| `Client/mobile/lib/core/api/documents.dart` | **Düzenle** | 16–17, 27, 39 | Fonlama rotası, alanı, bayrağı ya da menüsü çıkar. |
| `Client/mobile/lib/core/models/models.dart` | **Düzenle** | 123–124, 147, 236, 258, 272, 290, 323, 713 | Fonlama rotası, alanı, bayrağı ya da menüsü çıkar. |
| `Client/mobile/lib/core/network/graphql_client.dart` | **Düzenle** | 102 | Fonlama rotası, alanı, bayrağı ya da menüsü çıkar. |
| `Client/mobile/lib/core/release/release_gate.dart` | **Düzenle** | 9, 34, 41, 48, 90 | Fonlama rotası, alanı, bayrağı ya da menüsü çıkar. |
| `Client/mobile/lib/core/widgets/ui.dart` | **Düzenle** | 696 | Fonlama rotası, alanı, bayrağı ya da menüsü çıkar. |
| `Client/mobile/lib/features/admin/admin_print_funding.dart` | **Kaldır** | tüm dosya | Yalnız fonlama ekranı. |
| `Client/mobile/lib/features/admin/admin_screens.dart` | **Düzenle** | 14, 41–42, 73, 79, 95, 113, 116, 122, 125, 131, 144, 158, 185, 610, 972, 983, 1086, 1158, 1218, 1260–1261, 1264, 1269, 1276, 1283, 1291, 1295–1296, 1298, 1301, 1321–1323, 1325–1327, 1351, 1359–1360, 1371 | Fonlama menüsü ve sayaçları çıkar; yayınevi portalı ekranı da çıkar, portal yalnız web'de kalır. |
| `Client/mobile/lib/features/book/book_card.dart` | **Düzenle** | 43, 45–47, 51, 68, 71, 81, 152, 192 | Fonlama rotası, alanı, bayrağı ya da menüsü çıkar. |
| `Client/mobile/lib/features/book/book_detail_screen.dart` | **Düzenle** | 13, 151, 375, 378–380, 476–477 | Fonlama rotası, alanı, bayrağı ya da menüsü çıkar. |
| `Client/mobile/lib/features/community/community_screens.dart` | **Düzenle** | 11, 205, 357, 429, 533, 585–586 | Ortak bileşen içe aktarması yeni yola geçer; varsa destek metni çıkar. |
| `Client/mobile/lib/features/community/legal_documents.dart` | **Düzenle** | 42–43, 77, 89 | Web'deki yasal metinle aynı değişiklik. |
| `Client/mobile/lib/features/discovery/feed_screen.dart` | **Düzenle** | 19–20, 31, 34, 79, 81, 90–91, 96–100, 106–110, 122–123, 130, 139, 141, 310, 440, 442–443, 446, 462 | Fonlama rotası, alanı, bayrağı ya da menüsü çıkar. |
| `Client/mobile/lib/features/funding/checkout_screen.dart` | **Kaldır** | tüm dosya | Yalnız fonlama ekranı. |
| `Client/mobile/lib/features/funding/funding_shared.dart` | **Taşı + kaldır** | 21–22, 25, 37, 41, 48, 50, 58, 64, 85, 104, 116, 125–126, 158–159, 180–182, 186, 190, 213, 216, 235, 260, 291, 327, 350, 359, 367, 391, 423, 428, 431, 438, 448, 490, 524, 538, 543, 587–590, 604, 608, 613, 630, 640–645, 647–648, 650, 652 | `Notice`, `PanelCard`, `StatGrid` → `lib/core/widgets/panels.dart`. Altı başka ekran bunları kullanıyor. Gerisi silinir. |
| `Client/mobile/lib/features/funding/print_application_screen.dart` | **Kaldır** | tüm dosya | Yalnız fonlama ekranı. |
| `Client/mobile/lib/features/notifications/notifications_screen.dart` | **Düzenle** | 59–63 | Fonlama rotası, alanı, bayrağı ya da menüsü çıkar. |
| `Client/mobile/lib/features/printed/printed_books_screen.dart` | **Düzenle** | 18, 385 | Ortak bileşen içe aktarması yeni yola geçer; varsa destek metni çıkar. |
| `Client/mobile/lib/features/printed/printed_detail.dart` | **Düzenle** | 16, 111, 117, 228, 309, 326, 347, 477–478 | Ortak bileşen içe aktarması yeni yola geçer; varsa destek metni çıkar. |
| `Client/mobile/lib/features/profile/profile_screen.dart` | **Düzenle** | 25, 345, 347 | Fonlama rotası, alanı, bayrağı ya da menüsü çıkar. |
| `Client/mobile/lib/features/sessions/sessions_screen.dart` | **Düzenle** | 16, 313, 346, 524 | Ortak bileşen içe aktarması yeni yola geçer; varsa destek metni çıkar. |
| `Client/mobile/lib/features/shell/shell.dart` | **Düzenle** | 152 | Fonlama rotası, alanı, bayrağı ya da menüsü çıkar. |
| `Client/mobile/lib/features/writing/create_book_screen.dart` | **Düzenle** | 14, 109, 147, 171 | Ortak bileşen içe aktarması yeni yola geçer; varsa destek metni çıkar. |
| `Client/mobile/lib/features/writing/dashboard_screen.dart` | **Düzenle** | 404–405 | Fonlama rotası, alanı, bayrağı ya da menüsü çıkar. |
| `Client/mobile/lib/router.dart` | **Düzenle** | 8, 15–16, 35, 196–197, 200, 203–204, 206, 222, 245 | Fonlama rotası, alanı, bayrağı ya da menüsü çıkar. |

### Mobil testleri

| Dosya | Karar | Satırlar | Gerekçe / yapılacak |
| --- | --- | --- | --- |
| `Client/mobile/integration_test/app_journey_test.dart` | **Düzenle** | 131 | Fonlama beklentisi çıkar; geri kalan vakalar korunur. |
| `Client/mobile/integration_test/v01_auth_nav_test.dart` | **Düzenle** | 196, 272, 278 | Fonlama beklentisi çıkar; geri kalan vakalar korunur. |
| `Client/mobile/integration_test/v02_discovery_book_test.dart` | **Düzenle** | 52, 69, 82, 370 | Fonlama beklentisi çıkar; geri kalan vakalar korunur. |
| `Client/mobile/integration_test/v06_sessions_test.dart` | **Düzenle** | 4, 77 | Fonlama beklentisi çıkar; geri kalan vakalar korunur. |
| `Client/mobile/integration_test/v07_commerce_test.dart` | **Düzenle** | 3, 7, 19, 28, 33, 38, 221, 226, 263, 309, 324–325, 327, 330, 334, 336, 349–350, 355, 372, 380, 398, 408–409, 416, 421, 423, 433, 437, 439, 442, 444, 455, 462, 468, 476, 480, 482–484, 488, 491, 496, 507, 513, 516, 521–522, 526–527, 532, 534–535, 537–538, 546, 550, 564, 586, 589, 592, 598, 600, 603 | Dosya basılı kitap ve yayınevi akışını da kapsıyor. Yalnız fonlama, ödeme ve portal adımları çıkar. |
| `Client/mobile/test/core_logic_test.dart` | **Düzenle** | 13, 19–20, 351–353, 355–357, 408–411 | Fonlama beklentisi çıkar; geri kalan vakalar korunur. |
| `Client/mobile/test/funding_gate_test.dart` | **Kaldır** | tüm dosya | Kaldırılan özelliğin kendi testi. |
| `Client/mobile/test/integration/live_api_test.dart` | **Düzenle** | 26, 93, 105, 425, 429, 432–435, 438, 441, 446, 458–459 | Fonlama beklentisi çıkar; geri kalan vakalar korunur. |
| `Client/mobile/test/release_gate_test.dart` | **Düzenle** | 27, 30, 66, 92–94, 96 | Fonlama beklentisi çıkar; geri kalan vakalar korunur. |
| `Client/mobile/test/widget_test.dart` | **Düzenle** | 131 | Fonlama beklentisi çıkar; geri kalan vakalar korunur. |

### Docker ve depo kökü

| Dosya | Karar | Satırlar | Gerekçe / yapılacak |
| --- | --- | --- | --- |
| `.dockerignore` | **Düzenle** | 18 | `PRINT_*` değişkenleri, `.env.print*` satırları ya da basım kalıcı dizini çıkar. |
| `.gitignore` | **Düzenle** | 6, 25 | `PRINT_*` değişkenleri, `.env.print*` satırları ya da basım kalıcı dizini çıkar. |
| `compose.yaml` | **Düzenle** | 28–31 | `PRINT_*` değişkenleri, `.env.print*` satırları ya da basım kalıcı dizini çıkar. |
| `docker/.env.example` | **Düzenle** | 4–5 | `PRINT_*` değişkenleri, `.env.print*` satırları ya da basım kalıcı dizini çıkar. |
| `docker/bootstrap.py` | **Düzenle** | 12, 41–42 | `PRINT_*` değişkenleri, `.env.print*` satırları ya da basım kalıcı dizini çıkar. |

### Belgeler

| Dosya | Karar | Satırlar | Gerekçe / yapılacak |
| --- | --- | --- | --- |
| `Client/mobile/README.md` | **Düzenle** | 40 | Fonlama satırı çıkar. |
| `README.md` | **Düzenle** | 5, 12, 14, 20, 52, 56, 76, 91, 93 | Fonlama kurulumu ve sandbox talimatı çıkar. |
| `docs/book-authoring-reader-report.md` | **Kalsın** | 52 | Tarihli rapor, basılı katalog belgesi ya da genel sözcük eşleşmesi. |
| `docs/book-funding-discovery.md` | **Arşive taşı** | tüm dosya | `docs/archive/`, başına kaldırılma notu. |
| `docs/demo-content.md` | **Düzenle** | 30 | Fonlama talimatı ya da örneği güncellenir. |
| `docs/docker-development.md` | **Düzenle** | 43, 71 | Fonlama talimatı ya da örneği güncellenir. |
| `docs/print-funding-plan.md` | **Arşive taşı** | tüm dosya | `docs/archive/`, başına kaldırılma notu. |
| `docs/print-funding-report.md` | **Arşive taşı** | tüm dosya | `docs/archive/`, başına kaldırılma notu. |
| `docs/print-funding.md` | **Arşive taşı** | tüm dosya | `docs/archive/`, başına kaldırılma notu. |
| `docs/printed-catalog-editorial-review.html` | **Kalsın** | 51, 207 | Tarihli rapor, basılı katalog belgesi ya da genel sözcük eşleşmesi. |
| `docs/publisher-portal.md` | **Düzenle** | 22–23, 30, 34 | Fonlama talimatı ya da örneği güncellenir. |
| `docs/security/ASVS_5_0_0_MATRIX_TR.md` | **Kalsın** | 9 | Tarihli denetim kaydı; geçmişi değiştirilmez. |
| `docs/security/CHANGED_FILES_TR.md` | **Kalsın** | 54, 71 | Tarihli denetim kaydı; geçmişi değiştirilmez. |
| `docs/security/FINDING_LOCATIONS_TR.md` | **Kalsın** | 41 | Tarihli denetim kaydı; geçmişi değiştirilmez. |
| `docs/security/SECURITY_AUDIT_TR.md` | **Kalsın** | 28, 116, 132, 134 | Tarihli denetim kaydı; geçmişi değiştirilmez. |
| `docs/security/SECURITY_OPERATIONS_TR.md` | **Düzenle** | 7, 34–37, 45 | Çalışan `PRINT_*` talimatları çıkar, abonelik bayrakları eklenir. |
| `docs/security/SECURITY_TEST_RESULTS_TR.md` | **Kalsın** | 51, 77 | Tarihli denetim kaydı; geçmişi değiştirilmez. |
| `docs/security/STANDARDS_MAPPING_TR.md` | **Kalsın** | 35 | Tarihli denetim kaydı; geçmişi değiştirilmez. |
| `docs/security/THREAT_MODEL_TR.md` | **Kalsın** | 23, 36, 51, 56, 60, 64 | Tarihli denetim kaydı; geçmişi değiştirilmez. |
| `docs/security/collect-evidence.cjs` | **Kalsın** | 77 | Tarihli denetim kaydı; geçmişi değiştirilmez. |
| `docs/security/generate-asvs-matrix.cjs` | **Kalsın** | 79 | Tarihli denetim kaydı; geçmişi değiştirilmez. |
| `docs/server-startup.md` | **Düzenle** | 41–42, 84, 86 | Fonlama talimatı ya da örneği güncellenir. |
| `docs/session-access.md` | **Düzenle** | 20 | Fonlama talimatı ya da örneği güncellenir. |
| `docs/testing.md` | **Düzenle** | 129 | Fonlama talimatı ya da örneği güncellenir. |
| `docs/work-classification.md` | **Düzenle** | 59, 131 | Fonlama talimatı ya da örneği güncellenir. |

Toplam 265 dosya.
