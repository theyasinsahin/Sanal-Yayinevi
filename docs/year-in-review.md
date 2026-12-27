# Yılın özeti

Herkese ücretsizdir. Kişinin okuma yılını, isterse paylaşabileceği iki görselle gösterir. Bayrak: `YEAR_IN_REVIEW_ENABLED` (varsayılan kapalı). İlk yıl 2027'dir.

## Takvim

| Tarih (İstanbul) | Ne olur |
| --- | --- |
| 26 Aralık | Özet açılır. 1 Ocak - 25 Aralık sayılır; sayfa bunu söyler. |
| 1 Ocak | Aynı kayıt bütün yılla bir kez daha ve son olarak hazırlanır. Görsel adresi değişmez. |
| Şubat sonu | O yıl için yeni kayıt hazırlanmaz, çünkü günlük kayıtlar silinmeye başlar. Hazır özetler kalır. |

`year-in-review` işi her iki tarihte birer kez, okuyanlar, puan kazananlar ve o yıl okunan yazarlar için kayıt hazırlar. Diğer üyelerin özeti sayfayı açınca hazırlanır. Kişi ve yıl başına tek `YearInReview` kaydı vardır; hesap silinene kadar saklanır.

**Önemli:** Özet, `READING_HISTORY_ENABLED` açıldığı günden sonraki okumayı bilir. Geriye dönük doldurulamaz.

## Sürpriz

Özet okura sürprizdir: Paketler, Aktiflik ve yol haritası sayfalarında adı geçmez. 26 Aralık'ta kaydı hazırlanan ve gösterecek bir şeyi olan üyeye bir site içi bildirim gider ("Sana bir sürprizimiz var", tür `YEAR_IN_REVIEW`), o da `/yilin` sayfasını açar. Kişi ve yıl başına bir bildirim vardır. Özellik erken erişimdeyse yalnızca Yerli üyelere gider; erken erişim listesi `/yol-haritasi` sayfasında adını gösterdiği için sürpriz kalması istenirse erken açılmamalıdır.

## İçerik ve gizlilik

- Dakika, kitap, bölüm, bitirilen kitap, aktif gün, en uzun seri, puan, türler, en çok okunan 5 kitap, rozetler, en çok paylaşılan çizgi, en çok beğenilen 3 alıntı. Özel alıntılar da olabilir; sayfayı yalnızca sahibi görür.
- Yazara: yayımladığı bölüm, okur sayısı ve bitirilen okuma. 5 okurun altında sayılar gizlidir.
- Görseller (`/api/reports/yil/<rastgele>/okur.png` ve `yazar.png`) ad, satır, alıntı, kitap ya da rozet adı içermez.

## Ekran ve örnek veri

`/yilin` en yeni yılı, `/yilin/2027` o yılı açar. Yerel Docker ortamında örnek yıl:

```sh
./dev demo
./dev year <kullanıcı adı>
./dev year <kullanıcı adı> --remove
```

Sayfayı görmek için `docker/.env.local` içine `YEAR_IN_REVIEW_ENABLED=true` yazın. Özellik herkese açılmadan Betik Yerlisi üyelerine de verilebilir: `EARLY_ACCESS_FEATURES=yearInReview` ([ayrıntı](subscriptions.md#betik-yerlisinin-kendi-hakları)).

## Doğrulama

```powershell
npm.cmd --prefix Server run test:ci -- tests/yearInReview tests/freeForever.test.js
npm.cmd --prefix Client run test:ci -- YearInReview
npm.cmd --prefix Client run test:e2e -- year-in-review.spec.cjs
```

## Bilinen sınırlar

E-posta gitmez. Mobil uygulamada ekranı yoktur; bildirim orada yalnızca okunur.
