# Karanlık mod

Dal: `feature/dark-mode`

## Davranış

- **Tema** seçimi üç değerlidir: Sistem (varsayılan, cihazın açık/koyu ayarını izler), Açık, Koyu. Seçim anında uygulanır ve bu cihazda (`localStorage`, `app_theme`) saklanır. Başka sekmede değiştirilirse bu sekme de uyar.
- Seçim yeri: **Ayarlar › Görünüm › Tema** ve okuyucunun yan panelinde (yazı boyutu sürgüsünün altında).
- Sayfa boyanmadan önce `public/index.html` içindeki küçük betik temayı uygular; koyu temadaki okur beyaz bir çakma görmez. Adres çubuğu rengi (`theme-color`) de temayla değişir.

## Nasıl çalışır

- Tüm renkler `src/index.css` tokenlarından gelir (bileşen CSS'lerinde sabit renk sınırı `lint:colors` ile korunuyor). Koyu tema yalnızca taban paleti, durum renklerini ve gölgeleri `:root[data-theme="dark"]` altında değiştirir; kurallar, yumuşak zeminler ve gölgeler türetilmiş olduğu için kendiliğinden uyar.
- `--ink` ile boyanıp `--paper` ile yazılan koyu düğmeler ve rozetler koyu temada açık zemin / koyu yazı olur (tutarlı ters çevrilme).
- Vurgu (turuncu) üstündeki yazı koyu kalır (`--accent-contrast`).
- 3D hero kitabı fiziksel bir nesnedir: kapak koyu, sayfalar krem, iki temada da aynı. Logo koyu temada beyaz yazılı sürümü kullanır. SVG olmayan görseller koyu temada hafif kısılır.
- `src/utils/theme.test.js` koyu paletin kontrastını (metin ≥ 4.5:1) `index.css`'ten okuyarak her çalıştırmada ölçer.

## Bilinen sınırlar

- Yazarın bölüm metnine kendi verdiği yazı/zemin renkleri (editörde renk seçilmişse) temaya uymaz; koyu temada okunmayabilir.
- Yazdırmada koyu tema açık yazı basar. Yazdırma için açık temaya geçmek gerekir.
- Ana sayfa "Nasıl çalışır" sahneleri ve e-postalar bu PR'da gözden geçirilmedi (e-postalar kapsam dışı).
