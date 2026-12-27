# Kim oda açabilir? Aylık oda hakkı ve Ev Sahibi paketi

Oda açmak için izin istenmez. Paketi olmayan her üye ayda bir oda açar; Ev Sahibi ve Betik Yerlisi paketlerinde sınır yoktur. Tek istisna, yetkisi olan yazarın özel beta okur odasıdır ([ayrıntı](author-package.md)): aylık hakkı kullanmaz.

| Durum | Sayı | Tür |
| --- | --- | --- |
| Paketsiz | Ayda bir | Herkese açık |
| Ev Sahibi, Betik Yerlisi | Sınırsız | Herkese açık, takipçilere özel, kodlu |
| Yazar paketi | Ayrıca açık tek beta okur odası | Kodlu |

- Süre, son odanın açıldığı andan başlayan tam bir aydır (20 Aralık 10.15 → 20 Ocak 10.15, İstanbul saati). Kısa aylarda ayın son günü alınır (31 Ocak → 28 Şubat). Ayın 1’inde sıfırlanmaz.
- Odayı kapatmak ya da silmek süreyi bitirmez: hesap `createdAt` ile yapılır, silinmiş kayıtlar da sayılır. Paketi biten üye için de son açtığı odaya bakılır.
- Sınır, paketler satışa açılmadan önce de geçerlidir. Takipçilere özel ve kodlu türler ise satış başlayana kadar (`SUBSCRIPTIONS_ENABLED` kapalıyken) herkese açıktır; bu türler bugün ücretsiz kullanılıyor (`FREE_UNTIL_SALE`).
- `sessionAllowance` ekrana ne açılabileceğini ve yeni odanın tarihini söyler. Reddeden yer her zaman `createSession`'dır (`sessionAllowanceService.js`).
- Aynı anda gelen iki istek tek hakkı iki kez kullanamaz: ücretsiz açılan oda, üyenin bir önceki odasının kimliğini (ilk odada `first`) `Session.freeAfter` alanında tutar ve bu alanda üye başına tekil indeks vardır.
- Yönetici `/admin/session-access` ekranında bir üyenin oda açmasını gerekçeyle kapatabilir ve yeniden açabilir. Bu karar aylık haktan da paketten de üstündür. Açık odalar etkilenmez; karar ve `AdminAudit` kaydı aynı transaction'da yazılır. Bu alan genel kullanıcı düzenleme ekranından değiştirilemez.

## Ev Sahibi araçları

| Özellik | Hak | İşlemler |
| --- | --- | --- |
| Oturum takvimi | `HOST_SCHEDULE` | `scheduleSessionEvent`, `cancelSessionEvent` |
| Ortak ev sahibi (en çok 3) | `HOST_COHOST` | `setSessionCoHosts`, `leaveSessionCoHosts` |
| İstatistik | `HOST_ROOM_STATS` | `sessionStats` |
| Oturum notu, arşiv | `HOST_ARCHIVE` | `saveSessionNote`, `deleteSessionNote`, `sessionArchive` |
| Oda açıklaması ve kuralları (oda adı dahil) | `HOST_ROOM_PAGE` | `updateSessionPage` |

- Hak odanın sahibinde aranır. Ortak ev sahibinin paketi olması gerekmez ve ona paket kartı gösterilmez.
- Ortak ev sahibi takvimi, notları, oda açıklamasını ve kurallarını düzenler, odadaki yazıları kaldırır. Odayı kapatamaz, ortak ekleyemez, oda sahibinin yazısını silemez. Koda gerek kalmadan girer ve istediğinde ayrılır.
- “Hatırlat” herkese ücretsizdir. Oturumdan bir saat önce yalnız isteyenlere uygulama bildirimi gider. Saat değişirse ya da oturum iptal olursa aynı kişilere haber verilir. İş dakikada bir çalışır; `dedupKey` ikinci bildirimi önler.
- İstatistikte isim yoktur. Süre, planlanan oturumlardan ve ilk ile son yazının arasından hesaplanır. Kimin odada olduğu izlenmez.
- Taslak not yalnız odayı yönetenlere gider. Herkese açık odalarda oda adı, açıklaması ve kuralları, oturum başlığı ve yayınlanan not içerik denetiminden geçer.
- Paket bitince hiçbir şey silinmez: odalar, planlı oturumlar ve notlar kalır; yeni ücretli işlem yapılamaz. Planlanmış oturum yine iptal edilebilir, not yine silinebilir.
- Hesap silinince odaların takvimi, notları, hatırlatmaları ve ortaklık kayıtları da silinir.
- Ücretli (biletli) oda yoktur. Para aktarımı iyzico pazaryeri, alt üye işyeri ve vergi kurgusu ister.

Doğrulama: `sessionLimits`, `sessionEvents`, `sessionCoHosts`, `sessionStats`, `sessionPages`, `sessionAccess`, `sessionLifecycle` testleri; web `RoomPanels.test`, `SessionsPage.test`, `SessionDetail.test`; Playwright `host-room.spec.cjs`; mobil `rooms_test.dart`.

## Eski izin kayıtları

Başvuru ve onay akışı Aralık 2026'da kaldırıldı. `User.sessionCreationAccess` içinde artık yalnız `closedAt` okunur; veritabanındaki eski başvuru alanları (`status`, `reason` ve benzerleri) silinmez, okunmaz ve kimseyi engellemez. Taşıma komutu gerekmez. Eskiden reddedilmiş bir üyenin oda açması istenmiyorsa yönetici ekranından kapatılmalıdır. Backend ve web birlikte yayımlanmalıdır.
