# Oda açma izinleri ve Ev Sahibi paketi

Üyeler iki yoldan oda açar: yönetici onayıyla ayda bir herkese açık oda, ya da Ev Sahibi paketiyle onaysız ve sınırsız. Paketler satışa açılana kadar (`SUBSCRIPTIONS_ENABLED` kapalıyken) onaylı üye bugünkü gibi her türden, sınırsız oda açar. Tek istisna, yetkisi olan yazarın özel beta okur odasıdır ([ayrıntı](author-package.md)). Mevcut oturumların görünürlüğü ve katılım kuralları değişmez.

## Akış ve veriler

- Kullanıcı `/sessions` sayfasından 10–1000 karakterlik açıklamayla izin ister.
- `User.sessionCreationAccess`: `NONE → PENDING → APPROVED / REJECTED`. Ret veya izin kaldırma sonrasında yeniden başvuru yapılabilir.
- Başvuru açıklaması, başvuru/karar tarihleri, karar notu, inceleyen yönetici kimliği ve artan revizyon numarası saklanır. Aynı anda yinelenen başvurular tek kayıt olarak kalır.
- Kullanıcı yalnızca kendi başvurusunu görebilir. Admin `/admin/session-access` ekranında başvuruları durum filtresi ve sayfalama ile inceler. Bekleyenlerin sayısı yönetim özetinde gösterilir.
- Onay bekleyen başvurular onaylanabilir veya gerekçeyle reddedilebilir. Onaylı izin gerekçeyle kaldırılabilir. Kaldırma, mevcut oturumları kapatmaz; yeni oturum oluşturmayı engeller.
- Kullanıcı durumu 30 saniyede bir, sekmeye dönüldüğünde ve elle yenilenir. Yeni giriş gerekmez. Backend her oluşturma isteğinde veritabanındaki güncel izni kontrol eder.

## Kim ne açabilir?

| Durum | Onay | Sayı | Tür |
| --- | --- | --- | --- |
| Paketsiz | Gerekir | İstanbul ayında bir | Herkese açık |
| Ev Sahibi, Betik Yerlisi | Gerekmez | Sınırsız | Herkese açık, takipçilere özel, kodlu |
| Yazar paketi | Gerekmez | Açık tek beta okur odası | Kodlu |

- Aylık hak odanın açıldığı güne (`createdAt`) göre sayılır. Odayı kapatmak ya da silmek hakkı geri vermez. `Session.freeMonth` üzerindeki tekil indeks, aynı anda gelen iki isteğin tek hakkı iki kez kullanmasını önler.
- `sessionAllowance` ekrana ne açılabileceğini söyler. Reddeden yer her zaman `createSession`'dır (`sessionAllowanceService.js`).
- Yönetici `/admin/session-access` ekranında bir üyenin oda açmasını gerekçeyle kapatabilir. Bu karar onaydan da paketten de üstündür. Açık odalar etkilenmez, işlem `AdminAudit`'e yazılır.

## Ev Sahibi araçları

| Özellik | Hak | İşlemler |
| --- | --- | --- |
| Oturum takvimi | `HOST_SCHEDULE` | `scheduleSessionEvent`, `cancelSessionEvent` |
| Ortak ev sahibi (en çok 3) | `HOST_COHOST` | `setSessionCoHosts`, `leaveSessionCoHosts` |
| İstatistik | `HOST_ROOM_STATS` | `sessionStats` |
| Oturum notu, arşiv | `HOST_ARCHIVE` | `saveSessionNote`, `deleteSessionNote`, `sessionArchive` |
| Oda sayfası (ad, uzun açıklama, kurallar) | `HOST_ROOM_PAGE` | `updateSessionPage` |

- Hak odanın sahibinde aranır. Ortak ev sahibinin paketi olması gerekmez ve ona paket kartı gösterilmez.
- Ortak ev sahibi takvimi, notları ve oda sayfasını düzenler, odadaki yazıları kaldırır. Odayı kapatamaz, ortak ekleyemez, oda sahibinin yazısını silemez. Koda gerek kalmadan girer ve istediğinde ayrılır.
- “Hatırlat” herkese ücretsizdir. Oturumdan bir saat önce yalnız isteyenlere uygulama bildirimi gider. Saat değişirse ya da oturum iptal olursa aynı kişilere haber verilir. İş dakikada bir çalışır; `dedupKey` ikinci bildirimi önler.
- İstatistikte isim yoktur. Süre, planlanan oturumlardan ve ilk ile son yazının arasından hesaplanır. Kimin odada olduğu izlenmez.
- Taslak not yalnız odayı yönetenlere gider. Herkese açık odalarda oda sayfası, oturum başlığı ve yayınlanan not içerik denetiminden geçer.
- Paket bitince hiçbir şey silinmez: odalar, planlı oturumlar ve notlar kalır; yeni ücretli işlem yapılamaz. Planlanmış oturum yine iptal edilebilir, not yine silinebilir.
- Hesap silinince odaların takvimi, notları, hatırlatmaları ve ortaklık kayıtları da silinir.
- Ücretli (biletli) oda yoktur. Para aktarımı iyzico pazaryeri, alt üye işyeri ve vergi kurgusu ister.

Doğrulama: `sessionLimits`, `sessionEvents`, `sessionCoHosts`, `sessionStats`, `sessionPages`, `sessionAccess`, `sessionLifecycle` testleri; web `RoomPanels.test`, `SessionsPage.test`, `SessionDetail.test`; Playwright `host-room.spec.cjs`; mobil `rooms_test.dart`.

## Tutarlılık

Admin işlemleri güncel, aktif yönetici hesabını doğrular. Karar, başvuru revizyonuyla koşullu güncellenir; eski ekrandan verilen karar yeni başvuruyu veya başka yöneticinin kararını ezemez. İzin kararı ve `AdminAudit` kaydı aynı MongoDB transaction'ında yazılır; uygulamanın mevcut admin işlemleri gibi replica set gerektirir. İzin alanları genel kullanıcı düzenleme ekranından değiştirilemez.

## Yayına alma

Önce backend, sonra frontend yayımlanmalı. Eski kullanıcıların eksik izin kaydı `NONE` olarak okunur; veri taşıma komutu gerekmez. Eski `isPremium` alanı uygulamadan kaldırıldı; veritabanındaki değerleri okunmaz ve oturum açma yetkisi sağlamaz. Eski Premium kullanıcıları da başvurup onay almalıdır; otomatik izin aktarımı yapılmaz. Ücretli üyelik yönlendirmesi kaldırılmıştır.
