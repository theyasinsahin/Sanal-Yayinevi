# Haftalık okuma karnesi

Okur paketinin (`READER_WEEKLY_REPORT`) özelliğidir. Pazartesi 00:00 ile pazar 23:59 (İstanbul) arasını özetler; yalnızca kişinin kendi kayıtlarını kullanır.

## İçerik

Türlere göre dakika, kitap ve bölüm sayısı, aktif gün, seri, puan, kazanılan ve yarısı geçilmiş rozetler, haftanın satırı ve önceki haftayla kıyas. İki türü olan kitabın süresi türlere eşit bölünür, toplam değişmez. "Haftanın satırı", kişinin o hafta çizdiği satırlardan en çok kişiyle paylaştığıdır; başkalarının çizgileri kullanılmaz.

Hesap `services/readingRecap.js` içindedir ve [yılın özeti](year-in-review.md) ile ortaktır. Kaynağı `ReadingDay` günlük kaydıdır: 14 ay saklanır, kimseye gösterilmez, geçmişe dönük doldurulamaz.

## İş ve e-posta

- `weekly-reports` işi pazartesi 09:00'dan çarşamba sonuna kadar saatte bir çalışır. Kişi ve hafta başına tek kayıt vardır; işin tekrar çalışması ikinci kayıt ya da ikinci e-posta üretmez.
- E-posta yalnızca doğrulanmış adrese ve etkinlik varsa gider. Başarısız gönderim sonraki saatte denenir. Sunucu gönderimin ortasında kapanırsa e-posta tekrarlanmaz.
- Varsayılan açıktır. Ayarlar › Bildirimler'den ya da e-postadaki bağlantıdan kapanır. Bağlantı kapatmak için düğmeye basmayı ister, çünkü posta programları bağlantıları kendileri açar.
- E-postada satış ya da kampanya çağrısı yoktur, yalnızca ücretsiz öneriler vardır.

## Sayfa ve görsel

`/karne` son biten haftayı, `/karne/2027-01-04` o pazartesiyle başlayan haftayı açar. Karneler 13 ay saklanır ve paket bitince de okunur. Görsel `/api/reports/<rastgele>.png` adresindedir; yalnızca sayı ve tür içerir.

## Ortam değişkenleri

| Değişken | Varsayılan | Açıklama |
| --- | --- | --- |
| `WEEKLY_REPORT_ENABLED` | kapalı | Karneyi ve e-postayı açar |
| `READING_HISTORY_ENABLED` | kapalı | Günlük okuma kaydını başlatır. Kapalıyken süre 0 görünür. |

## Doğrulama

```powershell
npm.cmd --prefix Server run test:ci -- tests/weeklyReport tests/readingDays.test.js
npm.cmd --prefix Client run test:ci -- WeeklyReport ReaderPackage
npm.cmd --prefix Server run mail:preview
```

## Bilinen sınırlar

Karne mobil uygulamada yoktur, telefon tarayıcısında açılır. Render'ın ücretsiz planında sunucu uyuyorsa e-posta, sunucu uyandığında gider.
