# Arkadaşa özel altı çizili satırlar

Dal: `feature/shared-underlines`

Bir okur kitapta bir satırın altını çizip takip ettiği en fazla 10 kişiye gösterebilir. Çizgi herkese açık değildir ve bildirim göndermez.

Çizmek Okur paketindedir (`READER_UNDERLINE`). Satış kapalıyken herkese açıktır. Size paylaşılan çizgileri görmek, gizlemek ve kendi çizgilerinizi silmek her zaman ücretsizdir; paket bitince çizgiler silinmez. "Yalnız kendime çiz" seçeneği alıcısız çizgi oluşturur, alıntı defterinde not alınabilir ve `READER_QUOTE_NOTEBOOK` ister. [Paketler](subscriptions.md)

## Davranış

1. Okuyucuda metin seçilince açılan pencerede **Arkadaşa çiz** sekmesi vardır (yalnız giriş yapmış okurlar). Seçim tek bir paragrafın içinde, 3–500 karakter olmalıdır. Kişiler yalnız takip edilenlerden seçilir (ortak kişi seçici).
2. Alıcılar o bölümü açtığında satırın altı çizili görünür. Çizgiye dokununca **kimin çizdiği** ve şu işlemler çıkar:
   - **Bu çizgiyi gizle**: yalnız o alıcı için, yalnız o çizgi.
   - **Sessize al**: o kişinin tüm çizgileri bu okura görünmez. Ayarlar › Gizlilik'te listelenir ve geri alınabilir.
   - **Kullanıcıyı engelle**: PR 15'teki engelleme.
3. Çizen kişi kendi çizgilerini görür, kimlerle paylaştığını görür ve silebilir. Alıcılar birbirini görmez.
4. Ayarlar › Gizlilik › **Arkadaş çizgilerini göster** kapalıysa okur yalnız kendi çizgilerini görür.

## Kimin neyi gördüğü (sunucu süzer)

Bir okura şunlar gelmez: gizlediği çizgiler, sessize aldığı kişinin çizgileri, engel iki yönde de, pasif veya silinmiş hesaplar, okuyamadığı (gizli, silinmiş, erişimi olmayan) bölümler. Misafirler hiç çizgi görmez. Bir çizgi en fazla 10 kişiyle paylaşılır, bir kişi bir bölümde en fazla 50 çizgi paylaşabilir, çizme isteği IP başına 15 dakikada 40 ile sınırlıdır.

Sunucu, kaydedilen metnin bölüm içinde gerçekten geçtiğini ve paragraf sınırını aşmadığını denetler. Başka metin saklanıp başkasına gösterilemez.

## Çizgi, metin değişince nasıl bulunur

Çizgi, paragraf numarası ve karakter aralığının yanında metni ve çevresindeki 32'şer karakteri saklar. Yazar bölümü düzenlediğinde okuyucu çizgiyi şu sırayla arar (`Client/src/utils/highlightAnchor.js`):

1. Aynı paragrafta aynı yerde: `ok`.
2. Aynı paragrafta başka yerde: çevresi en iyi uyan yer, `shifted`.
3. Başka paragrafta: çevresi en iyi uyan yer, eşitse en yakın paragraf, `moved`.
4. Hiçbir yerde yoksa `changed`: çizgi silinmez, paragrafın altında "Çizilmiş bir satır değişti" notuyla durur.

Konumlar UTF-16 kod birimi olarak sayılır (JavaScript ve Dart'ta aynı). Algoritmanın ortak sözleşmesi `docs/test-vectors/highlight-anchors.json` dosyasındadır. İstemci testi her vektörü çalıştırır. Mobil uygulama (Flutter) aynı dosyayla aynı sonuçları vermelidir.
