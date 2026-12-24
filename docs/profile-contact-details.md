# Profil iletişim bilgileri

Kullanıcı, **Profili düzenle** içinde isteğe bağlı olarak telefon numarası, sosyal medya hesapları (Instagram, X, TikTok, YouTube, Facebook, LinkedIn, Threads, Pinterest, Letterboxd, VSCO) ve web sitesi ekler. Kayıt formu değişmez.

## Gizlilik
Her bilginin görünürlüğü ayrıdır: `EVERYONE` (herkese açık), `FOLLOWERS` (onaylanmış takipçiler), `NOBODY` (herkese kapalı). Formda telefon kapalı, eklenen hesaplar açık başlar.

Kural sunucuda uygulanır (`visibleContactDetails`, `Server/src/utils/profileAccess.js`); görülemeyen bilgi yanıtta hiç yer almaz:
- Gizli profil, "herkese açık" bilgileri de takipçi olmayanlardan saklar.
- Profil sahibinin engellediği kişi hiçbir iletişim bilgisini görmez.
- Sahip ve yöneticiler (yönetim panelinde salt okunur) hepsini görür; form bunu kullanıcıya açıkça söyler.
- Hesap silindiğinde liste boşaltılır.

## Biçim
Doğrulama `Server/src/utils/contactDetails.js` içindedir. Telefon uluslararası biçimde (`+90…`) saklanır; numara SMS ile doğrulanmaz. Hesaplarda yalnızca kullanıcı adı/yolu saklanır, bağlantı her zaman ilgili ağın bilinen adresiyle sunucuda kurulur; böylece simgenin altına başka bir site gizlenemez.

`updateProfile(contactDetails:)` listenin tamamını değiştirir; alan gönderilmezse (ör. mobil uygulama) kayıt korunur. Mobil uygulamada bu alanların ekranı henüz yoktur.
