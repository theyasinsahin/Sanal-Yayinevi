# Sosyal medya ve story paylaşımı

Kitap kartı/detayı, basılı kitap detayı, alıntı kartı, profil, bölüm editörü, bölüm okuyucusu ve açık oturumlarda paylaşım seçenekleri bulunur. Mevcut Betik mesajıyla kitap/alıntı gönderme seçeneği korunur. Editörde bölüm paylaşımı, bekleyen kayıtların tamamlanmasını bekler; kayıt başarısızsa pencere açılmaz.

## Kullanıcı akışı

Paylaş penceresi; WhatsApp, Telegram, X, bağlantı kopyalama, metin+bağlantı kopyalama ve görsel indirme sunar. Tarayıcı destekliyorsa cihazın paylaşım menüsü ve görsel dosyasıyla paylaşım da görünür. Native paylaşım için görsel önceden yüklenir; paylaşım çağrısı doğrudan kullanıcı tıklamasında yapılır. İptal işlemi hata veya başarılı yayın olarak gösterilmez.

Görsel tarayıcıda hazırlanır: `Client/src/utils/shareCard.js`, `Client/public/social-share/sahneler/` altındaki boş sahnenin üstüne kapağı ve yazıları canvas ile basar. Kullanıcı Story / Durum (1080 × 1920) veya Gönderi (1080 × 1350) seçer. Yazı alanları fotoğrafların üstünden ölçülmüştür; bir sahne değişirse ölçüleri de yenilenmelidir. Çizim yapılamazsa genel Betik görseli kullanılır ve pencerede bu söylenir. [Dosya ve boyut tablosu](../Client/public/social-share/README.md).

Basılı kitapta kişi, o kitap için kendi okuma kaydı varsa puanını ve yorumunu ayrı ayrı ekleyebilir. İkisi de kapalı gelir ve bilginin görseli gören herkese açılacağı pencerede yazar. Puan ve yorum bağlantıya veya önizlemeye eklenmez.

Görselde kullanılan bilgiler `getSocialShare` yanıtındaki `card` alanından gelir ve aynı gizlilik denetimlerinden geçer: spoiler alıntının metni ve gizli profilin adı bu alana konmaz. Bölümde yalnızca ilk sayfa kadar metin (en çok 1300 karakter) verilir; kitapta içerik uyarısı olması metni gizlemez. `stats` alanındaki sayılar yalnızca herkese açık içerikten hesaplanır; takip listesi gizliyse takipçi ve takip sayısı verilmez. Katalogdaki yayınevi siteleri (`Server/src/utils/coverHosts.js`) CORS izni vermediği için tarayıcı bu kapakları görsele basamaz; kapaklar `/share/cover/:kitapId` üzerinden aktarılır. Bu yol yalnızca paylaşıma açık kitaplar, yalnızca listedeki alan adları ve en çok 5 MB görseller için çalışır. Listede olmayan ve CORS izni vermeyen bir adresteki kapak yerine kitabın adı basılır. Yayın sırası: önce sunucu, sonra web; yeni web sürümü `card` alanını bekler.

Web Share API, paylaşım hedeflerini işletim sistemi/tarayıcıya bırakır. Belirli bir uygulamanın story ekranını veya Instagram bağlantı etiketini otomatik açma garantisi yoktur. Görsel indirme ve metin/bağlantı kopyalama bu durumlar için sunulur. [Web Share API](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share).

## Bağlantılar ve önizlemeler

`getSocialShare(type, id)` sunucudan herkese açık paylaşım bilgilerini getirir. Dışarı giden bağlantılar API sunucusunda `/share/{book|chapter|quote|profile|session}/{adres}?webOrigin=…` adresine gider. Kitap, bölüm ve oturumlarda kalıcı okunabilir adres, profillerde kullanıcı adı kullanılır; alıntılarda ID korunur. Eski ID paylaşım bağlantıları da çalışır. Bu GET endpoint'i JavaScript çalıştırmayan mesajlaşma botlarına Open Graph ve Twitter meta etiketleri döndürür; normal tarayıcıyı ilgili web sayfasına yönlendirir. JavaScript kapalıysa aynı sayfada doğrudan bağlantı bulunur. 

### İçeriğe özel önizleme görseli

`og:image`, `/share/{tür}/{adres}/onizleme.jpg?v=…` adresini gösterir. Görseli (1200 × 630) sunucu, `@napi-rs/canvas` ile `Server/assets/share-preview/` altındaki boş sahnenin üstüne çizer. Çizim kodu tarayıcıdakiyle aynıdır (`shareCardPaint.js`, iki kopya; test farklılığı yakalar). Kendi kapak fotoğrafı olan odalarda önizleme o fotoğraf olarak kalır.

- **Gizlilik:** Her istekte içerik yeniden denetlenir; gizlenen veya silinen içerik 404 döner. Uygulamaların daha önce sakladığı önizleme geri alınamaz.
- **Güncelleme:** `v`, görselde görünen bilgilerden üretilir. Ad veya kapak değişince adres de değişir. Tasarım değişirse `sharePreviewService.js` içindeki `DESIGN` artırılmalıdır.
- **Kapak kaynakları:** Sunucu yalnızca `res.cloudinary.com`, `coverHosts.js` listesindeki yayınevi siteleri ve Google profil fotoğrafı adreslerine istek atar. Başka adresteki kapak yerine kitabın adı basılır. En çok 5 MB ve 16 megapiksel kabul edilir.
- **Yük:** Çizimler tek tek yapılır, son 40 görsel bellekte tutulur, en çok 12 görsel sırada bekler. Sıra doluysa veya çizim yapılamazsa genel `link-preview.jpg` görseline yönlenir.

Bölüm bağlantısı `/kitap/:kitapAdresi/bolum/:bolumAdresi`, alıntı bağlantısı `/quotes/:quoteId` şeklindedir. Eski `/book-reader/:bookId?chapter=:chapterId` bağlantıları yeni adrese yönlenir. Bağlantıdaki bölüm, kayıtlı okuma ilerlemesinden önceliklidir. Silinmiş içerik bağlantılarında içerik bulunamadı sayfası gösterilir. Alıntı sayfası `getQuoteById` ile tek alıntıyı yükler. [Adres kuralları ve yayın sırası](readable-urls.md).

Taslak/silinmiş kitaplar, onay bekleyen basılı kitaplar, gizli alıntılar ve özel/takipçilere özel oturumlar dışarıya açılmaz. Bölüm önizlemelerine tam bölüm metni konulmaz, yalnızca ilk satırlar görünür. Spoiler alıntının metni önizlemeye veya dış paylaşım açıklamasına konulmaz. Gizli profil bağlantısı paylaşılabilir, ancak adı ve biyografisi dış önizlemeye aktarılmaz. İçerik kaldırılmış veya gizlenmişse eski paylaşım bağlantısı da yeniden denetlenerek 404 döner. Önizleme yanıtları `no-store` olarak verilir.

## Ortam ayarları

Web tarayıcısında mevcut origin kullanılır; localhost'ta çalışma otomatik olarak canlı siteye yönlenmez. Port içermeyen localhost veya web dışı origin'i için `REACT_APP_PUBLIC_WEB_URL` kullanılabilir; yoksa sunucunun `CLIENT_URL` değeri kullanılır. Sunucudaki `CLIENT_URL`, gerçek web adresiyle eşleşmelidir. Üretimde bu origin dışında yönlendirme kabul edilmez. `SHARE_ALLOWED_WEB_ORIGINS` yalnızca geliştirmede ilave yerel önizleme adreslerini izin listesine ekler.

API sunucusundaki `/share/*` GET yolu GraphQL middleware'inden önce kaydedilmiştir. Dağıtımın bu yolu Express uygulamasına ulaştırması, web dağıtımının da `/quotes/:quoteId` gibi SPA yollarını ve `public/social-share` dosyalarını sunması gerekir. Yerel bağlantıların internetten erişilebilir olmaması doğaldır; gerçek mesajlaşma önizlemeleri için web ve API adreslerinin herkese açık olması gerekir.

Doğrulama: `Server/tests/socialSharing.test.js`, `Server/tests/sharePreview.test.js`, `Client/src/utils/shareCardPaint.test.js`, `Client/src/utils/socialSharing.test.js`, `Client/src/components/Sharing/SocialShare.test.jsx` ve okuyucunun bölüm bağlantısı testleri. Gerçek cihazdaki hedef uygulama seçenekleri cihaz ve uygulama kurulumuna bağlıdır.
