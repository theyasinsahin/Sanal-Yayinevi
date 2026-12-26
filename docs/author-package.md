# Yazar paketi özellikleri

Yetkiler `config/entitlements.js` içindedir. Satış kapalıyken kurallar için abonelik planına bakın: [plan](plans/abonelik-ve-yayinevi-plani.md). Paket bitince hiçbir kayıt silinmez; yalnızca yeni işlem açılamaz.

## Okur listesi

`bookReaderTotals` toplam okur ve bitiren sayısını yazara ücretsiz verir. Adların olduğu `getBookReaders`, `AUTHOR_NAMED_READERS` ister. `privacySettings.authorCanSeeReading` kapalı olan okur yine sayılır, listede "Gizli okur" olur. Bu ayarın aydınlatma metni `TODO(KVKK)`.

## Beta okur odası

`createSession(input: { purpose: BETA, type: PRIVATE, … })` oda açma izni istemez, `AUTHOR_BETA_ROOM` ve en az bir dijital kitap ister. Yazarın aynı anda bir açık beta odası olur (`one_open_beta_room` dizini). Oda, genel listede yalnızca sahibine görünür. Web: `/odalar?yeni=beta`.

## Planlı bölüm yayını

- `scheduleChapter` yalnızca yayında olan kitabın gizli bölümünü, en çok bir yıl sonrasına planlar. Bekleyen bölümün varlığı, başlığı ve sayısı okura hiçbir yoldan görünmez (`utils/chapterAccess.js`).
- `scheduled-chapters` işi dakikada bir çalışır. Tek koşullu yazma yayınlar; bildirim yalnızca o yazmayı kazanan işten gider.
- Zamanı gelen bölüm boşsa, kitap taslağa çekilmişse ya da metin denetimi engellerse bölüm yayınlanmaz, `scheduleState: BLOCKED` olur ve yazara bildirim gider.
- Elle açmak planı bitirir. Plan kaldırılınca bölüm gizli kalır.
- **Dağıtım notu:** iş sunucunun içindedir. Render'ın ücretsiz planında sunucu uyursa bölüm, sunucu uyandığında yayınlanır.

## Baskıya hazır PDF ve EPUB

- `requestBookExport` işi sıraya alır, `book-exports` işi üretir, `GET /api/exports/:id` dosyayı yalnızca oturum anahtarıyla sahibine verir. Dosya MongoDB'de 7 gün kalır; hesap silinince o da silinir.
- PDF 13,5 × 21 cm'dir. Yazı tipi Literata'dır (`Server/assets/book-fonts`, OFL). Sözcükler satır sonunda bölünmez. Kapak ve künye eklenmez; başlık sayfasının arkası künye için boştur.
- Dış adreslerdeki resimler indirilmez, sayısı yazara bildirilir. Yazı tipinde olmayan karakterler de bildirilir.
- Sınırlar: günde 20 yeni dosya, 15 dakikada 60 indirme, 6 milyon karakter, 15 MB.

## Mobil

Uygulama planlamayı, plan kaldırmayı ve beta odasını destekler. Dışa aktarma ve ön değerlendirme isteği web sitesindedir. Kilitli özellikte fiyat, paket adı ya da bağlantı gösterilmez.
