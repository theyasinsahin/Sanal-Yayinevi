# Mail imzası

`yasin-sahin.html`, Gmail'de kullanılan imzanın kaynağıdır. Logo `https://betik.digital/images/mail/betik-imza.png` adresinden yüklenir (`Client/public/images/mail/`). Bu dosya silinir veya taşınırsa daha önce gönderilmiş maillerdeki logo da kaybolur.

- Logo PNG'dir, çünkü Gmail SVG göstermez. Kâğıt rengi zemin görselin içindedir; böylece koyu temada da okunur.
- Sosyal medya ikonları aynı klasördedir (`instagram.png`, `facebook.png`, `x.png`, `linkedin.png`, `tiktok.png`); çizimler sitedeki gibi Font Awesome'dandır.
- Logo 448 piksel üretilir, 112 piksel gösterilir.
- Yazı tipi Georgia'dır: mail programları sitenin Literata yazı tipini yüklemez.

Kurmak için dosyayı tarayıcıda aç, tümünü seçip kopyala ve Gmail'de Ayarlar > Genel > İmza alanına yapıştır.
