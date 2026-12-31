# Betik logosu

Yasin'in hazırladığı özgün dosyalar; her biri SVG ve saydam PNG olarak durur.

| Dosya | İçerik |
| --- | --- |
| `betik-yazi` | Tam logo: BETİK yazısı ve kurdele |
| `betik-amblem` | Kurdeleli B harfi; dar yerler ve uygulama simgeleri |
| `betik-kurdele` | Yalnız kurdele; tarayıcı sekmesi simgesi |

Renkler: harfler `#1f1b16` (koyu zeminde beyaz), kurdele `#ff4f23`.

Kullanılan kopyalar bunlardan türetilir; logo değişirse hepsi birlikte yenilenir:

- Site: `Client/public/images/logo/` (boşlukları kırpılmış SVG, `-beyaz` olanlar koyu zemin için), `Client/src/components/Logo`
- Betik hesabının profil fotoğrafı: `Client/public/images/logo/betik-profil.png`
- Tarayıcı ve ana ekran simgeleri: `Client/public/icons/`
- Paylaşım kartları: `shareCardPaint.js` içindeki `LOGO_*` çizimleri (web ve sunucu kopyası)
- Hazır paylaşım görselleri: `Client/public/social-share/*.jpg`
- Ana sayfada ilk kitap yüklenene kadar görünen kapak: `Client/public/images/book-cover-betik.webp` (yazısız hali `book-placeholder.webp`, kapağı olmayan kitaplar için)
- Mobil uygulama: `Client/mobile/assets/images/betik_yazi.png` ve `app_icon.png`
