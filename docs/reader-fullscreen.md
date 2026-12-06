# Okuyucuda tam ekran modu

Telefonda okurken gezinme çubuğu, araç çubuğu ve sistem çubukları gizlenir; yalnızca metin ve 2 px ilerleme çizgisi kalır.

## Kullanıcı davranışı (web, Android, iOS aynı)
- Okuyucu araç çubuğundaki **Tam ekran** düğmesi modu açar; çubuk **Tam ekrandan çık** olur.
- Açıkken metne tek, kısa ve hareketsiz bir dokunuş araç çubuğunu getirir/gizler. Kaydırma, uzun basma, metin seçimi, düğme ve paneller dokunuş sayılmaz.
- Son seçim hatırlanır: web `localStorage` (`app_reader_immersive`), uygulama `ReadingPreferences` (aynı anahtar). Okuyucudan çıkınca sistem çubukları geri gelir, tercih kalır.
- Uygulamada geri tuşu önce araç çubuğunu getirir, ikinci basış okuyucudan çıkar. Webde `Esc` modu kapatır.
- Okuyucunun üstüne başka sayfa açılırsa (ör. giriş) o sayfa için sistem çubukları geri gelir.

## Web (`Client/src/hooks/useReaderImmersive.js`)
- Yalnızca `(max-width: 640px)` için geçerli; daha geniş ekranda düğme yoktur.
- Mod açıkken `html.reader-immersive`: gezinme çubuğu kalkar, `--navbar-height: 0`, `viewport-fit=cover` yalnızca bu sürede eklenir ve güvenli alan boşlukları uygulanır.
- Fullscreen API olan tarayıcılarda (Android Chrome) gerçek tam ekrana da geçilir; sistem hareketiyle çıkılırsa mod da kapanır.
- **iPhone Safari Fullscreen API'yi sunmaz**: orada yalnızca uygulama arayüzü gizlenir. Gerçek tam ekran için siteyi ana ekrana ekleyip PWA olarak açmak gerekir (manifest `display: standalone`).

## Uygulama (`Client/mobile/lib/features/reader/reader_chrome.dart`)
- Android: `SystemUiMode.immersiveSticky` (kenardan kaydırınca çubuklar geçici gelir); çentik alanı için `windowLayoutInDisplayCutoutMode=shortEdges` (`styles.xml`).
- iOS: durum çubuğu `SystemUiOverlay` listesi boşaltılarak gizlenir; ana ekran çizgisi `BetikFlutterViewController` (`AppDelegate.swift`, `Main.storyboard`) üzerinden `betik/reader_chrome` kanalıyla gizlenir.
- Dokunuş alanı yalnızca okunan metindir (`ReaderTapZone`): seçilebilir metin dokunuşu hareket yarışında yuttuğu için ham işaretçi dinlenir.

## Doğrulama
- Web: `src/hooks/useReaderImmersive.test.js`, `BookReader.test.jsx`, `e2e/book-reader.spec.cjs`.
- Uygulama: `test/reader_fullscreen_test.dart` (sistem çubuğu çağrıları, dokunuş alanı, ekran davranışı).
- Gerçek cihazda elle bakılması gerekenler: Android çentikli telefonda üst boşluk, iOS'ta durum çubuğu ve ana ekran çizgisinin gizlenmesi (Swift tarafı Xcode olmadan derlenemedi; CI `flutter build ios` adımı derlemeyi sınar).
