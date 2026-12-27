# "Basılsa alırım"

Okur, tamamlanmış ve yayında olan dijital bir kitap için "basılsa alırım" der. Ücretsizdir, satın alma sözü değildir ve para toplanmaz. Bayrak: `PRINT_INTEREST_ENABLED` (varsayılan kapalı).

## Kurallar

- Hesap başına kitap başına tek kayıt vardır (`PrintInterest`, tekil dizin) ve geri alınabilir. Geri almak her zaman çalışır.
- Kitap dijital, yayında ve yazımı tamamlanmış olmalıdır. Yazar kendi kitabı için kayıt veremez.
- Yalnızca e-postası doğrulanmış, açık hesaplar sayılır. Dondurulan ya da silinen hesap sayımdan düşer; silinen hesabın kaydı da silinir.
- Puan ve rozet kazandırmaz. İşlem 15 dakikada 60 ile sınırlıdır.
- Yazar 50, 100 ve 200'e ulaşınca birer kez bildirim alır. Sayı düşüp yeniden yükselirse bildirim tekrarlanmaz.
- Yayınevine her yerde "bağlayıcı olmayan ilgi" olarak gösterilir, kimlerin kayıt verdiği hiçbir yanıtta yoktur.

Kitap sayfasında düğme "Kitabı Oku"nun hemen yanındadır; üye olmayan da görür, basınca kayıt istenir. Tamamlanan kitaba yeni bölüm gelmediği için "Takip Et" orada beğeni ve kaydetmenin yanında durur.

Sayı, yazarın [yayınevine talep](publisher-offers.md) gönderebilmesinin koşuludur.

## Doğrulama

```powershell
npm.cmd --prefix Server run test:ci -- tests/printInterest.test.js tests/offerPrivacy.test.js
npm.cmd --prefix Client run test:ci -- PrintInterest
```

## Bilinen sınırlar

Sayı bir talep göstergesidir, satış tahmini değildir. Aynı kişinin iki doğrulanmış hesabı iki kez sayılır.
