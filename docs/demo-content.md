# Örnek (demo) içerik

Tasarımları gerçekçi veriyle incelemek için yerel Docker veritabanına (`betik_dev`) kurgusal içerik ekler.
Gerçek kişi, kitap, ISBN veya ödeme kaydı **yoktur**.

```bash
./dev up            # yığın açık değilse
./dev demo          # örnek içeriği ekler (tekrar çalıştırmak güvenli)
./dev demo --remove # yalnızca örnek kayıtları siler
```

## Ne eklenir
12 hesap (6 yazar, 5 okur, 1 yayınevi), 10 dijital kitap (taslak, yazılıyor, tamamlandı; 30 bölüm, bir gizli bölüm),
13 basılı katalog kaydı (biri onay bekliyor), yorumlar ve yanıtlar, paragraf yorumları, alıntılar (alıntı metinleri bölüm
metninden birebir kesilir) ve yeniden paylaşımlar, 6 okuma odası (herkese açık, takipçilere özel, özel), 4 mesajlaşma,
bildirimler, puan olayları (günlük/haftalık/aylık liderlik), rozetler, okuma ilerlemesi ve ayraçlar, gizli profilli bir okur.

## Paketler ve yayınevi görüşmeleri
`./dev features` (önce `./dev demo`) yeni ekranları doldurur, `./dev features --remove` yalnız bu kayıtları siler:
hediye paketler (`aylin` Yazar, `baris` Okur, `selin` Ev Sahibi, `zeynep` Betik Yerlisi; `kerem` ve `cem` paketsiz),
fiyat listesi olan ortak yayınevi (`golge`), süren bir talep, `kerem`'i bekleyen bir teklif, başarı bedeli, giriş yapamayan 130 örnek okurun
"Basılmasını istiyorum" işaretleri, okuma günleri, oda takvimi ve yol haritası. Gerekli bayraklar: docs/docker-development.md.
Yılın özeti için ayrıca `./dev year baris.tan`.

## Giriş
E-postalar `ad@betik-ornek.test` biçimindedir: `aylin`, `kerem`, `selin`, `mert`, `deniz`, `ela` (yazarlar),
`baris`, `cem`, `nehir`, `zeynep`, `onur` (okurlar, `onur` gizli profil), `golge` (yayınevi, `/publisher`).
Hepsinin parolası `docker/.env.local` içindeki `DEV_SEED_PASSWORD` değeridir (`admin@betik-dev.invalid` ile aynı).
Özel oda (`Gece Okurları`) erişim kodu da aynı değerdir. Yönetici görünümü için `admin@betik-dev.invalid`.

## Kapak görselleri
`docker/fetch-demo-covers.py`, The Metropolitan Museum of Art Open Access (CC0) API'sinden kamu malı resimleri
`Client/public/dev-covers/` altına indirir (git dışı; künye `CREDITS.md`). `./dev demo` bunu otomatik çalıştırır;
mevcut dosyalar yeniden indirilmez. İnternet yoksa kapaklar boş kalır, seed yine çalışır.

## Güvenlik ve geri alma
- Betik yalnızca `NODE_ENV=development`, `mongo:27017/betik_dev` yapılandırmasında çalışır; aksi halde durur.
- Tüm örnek belgelerin `_id` değeri ayrılmış aralıktadır (ilk bayt `0xd3`); `--remove` yalnızca bu aralığı siler.
- Ekleme "yoksa oluştur" mantığıyla çalışır; örnek kayıtları elle düzenlediyseniz yeniden çalıştırma değişikliğinizi ezmez
  (sıfırlamak için `--remove` sonra `./dev demo`).
- Veri tanımları: `Server/src/data/demoContent.js`, betik: `Server/src/scripts/seedDemoContent.js`, bütünlük testi: `Server/tests/demoContent.test.js`.
