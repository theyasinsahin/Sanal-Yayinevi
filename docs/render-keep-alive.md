# Render sunucusunu uyutmama (keep-alive)

API sunucusu (`https://sanal-yayinevi.onrender.com`) Render'ın **Free** planında
çalışıyor. Bu plan, gelen trafik olmayınca sunucuyu kapatır. Bu belge kuralları,
kurulan iki katmanlı yapıyı ve dış servisin kurulumunu anlatır.

## Render Free kuralları (Aralık 2026, [render.com/docs/free](https://render.com/docs/free))

| Konu | Kural |
| --- | --- |
| Uyku | 15 dakika boyunca **gelen** trafik olmazsa servis kapanır. |
| Uykuyu ne engeller | Gelen HTTP istekleri ve açık WebSocket bağlantılarından gelen mesajlar. Sunucunun dışarıya attığı istekler (MongoDB, Cloudinary, print worker) sayılmaz. |
| Uyanma | Sonraki HTTP isteği ya da yeni WebSocket bağlantısı servisi açar; yaklaşık **1 dakika** sürer. |
| Saat hakkı | Her workspace'e ayda **750 saat**. Uyuyan servis saat harcamaz. Saat biterse Render ay sonuna kadar **bütün** Free servisleri askıya alır. |
| Yeniden başlatma | Render bir Free servisi **her an** yeniden başlatabilir. |
| Trafik | Dışarıya alışılmadık yoğunlukta trafik başlatan Free servis askıya alınabilir. 10 dakikada bir istek bu sınırın çok altındadır. |

Hiç uyumayan tek servis ayda 720 (30 gün) – 744 (31 gün) saat harcar; 750 saate
sığar. Bu yüzden aynı Render workspace'inde **başka bir Free servis açılmamalıdır**.
Açılırsa saat ay bitmeden tükenir ve API dahil hepsi askıya alınır. Böyle bir
ihtiyaç olursa önce API'yi ücretli plana (Starter) taşıyın; ücretli planlar hiç uyumaz
ve bu düzenek gereksiz kalır.

## Kurulan yapı

1. **`GET /healthz`** – Veritabanına dokunmayan, `{"status":"ok"}` döndüren hafif uç.
   Rate-limit ve sıkıştırma katmanlarından önce çalışır; ziyaretçilerin istek
   kotasını harcamaz. `HEAD` isteğine de 200 verir.
2. **Sunucu içi keep-alive** (`Server/src/services/keepAlive.js`) – Sunucu, 10
   dakikada bir **kendi açık adresine** (`RENDER_EXTERNAL_URL/healthz`) istek atar.
   İstek internete çıkıp Render'ın proxy'sinden geri girdiği için gelen trafik
   sayılır. Render'da (`RENDER=true`) kendiliğinden açılır; yerelde ve testlerde
   kapalıdır. Başarısız istekler loglanır, sunucu çökmez.
3. **Dış servis (yedek)** – Sunucu içi ping, Render sunucuyu yeniden başlattığında
   ya da başka bir nedenle uyuduğunda sunucuyu **uyandıramaz**. Dışarıdaki bir
   zamanlayıcı 10 dakikada bir istek atarak bu boşluğu kapatır. Kurulumu aşağıda.

İki katman birlikte en fazla 10 dakikada iki istek üretir; trafik ve maliyet
etkisi yok sayılabilir.

### Ortam değişkenleri (hepsi isteğe bağlı)

| Değişken | Varsayılan | Açıklama |
| --- | --- | --- |
| `KEEP_ALIVE_ENABLED` | açık (yalnız Render'da) | `false` verilirse keep-alive kapanır. |
| `KEEP_ALIVE_URL` | `RENDER_EXTERNAL_URL` + `/healthz` | Özel alan adı ya da Render dışı bir sunucu için ping adresi. |
| `KEEP_ALIVE_INTERVAL_MS` | `600000` (10 dk) | 60000–840000 arası olmalı; 15 dakikalık sınırın altında kalır. |

`RENDER` ve `RENDER_EXTERNAL_URL` değerlerini Render kendisi verir; Render
panelinde ek ayar gerekmez.

## Dış servis kurulumu: cron-job.org (önerilen)

Ücretsizdir, dakika hassasiyetinde çalışır ve hata olursa e-posta gönderir.

1. <https://cron-job.org> adresinde hesap açın.
2. **Create cronjob** seçin.
3. **Title**: `Betik API keep-alive`.
4. **URL**: `https://sanal-yayinevi.onrender.com/healthz`
5. **Execution schedule**: *Every 10 minutes*.
6. **Notify me when**: *execution of the cronjob fails* açık olsun. Sunucu bir
   sorun yaşarsa e-posta gelir.
7. **Advanced** sekmesinde **Timeout** değerini izin verilen en yüksek değere çıkarın.
   Uyuyan sunucunun açılması 1 dakika sürebilir. İstek zaman aşımına düşse bile
   sunucuyu uyandırır ve sonraki çalıştırma başarılı olur.
8. Kaydedin, **Test run** ile 200 yanıtı geldiğini görün.

> **Bu değişiklik canlıya çıkana kadar** `/healthz` canlı sunucuda yoktur ve 404
> döner. 404 yanıtı da sunucuyu uyanık tutar, ancak cron-job.org bunu hata sayar
> ve çok sayıda hatadan sonra işi kapatabilir. Canlıya çıkışa kadar şu ayarı
> kullanın, sonra yukarıdaki basit GET ayarına dönün:
>
> - **URL**: `https://sanal-yayinevi.onrender.com/`
> - **Advanced → Request method**: `POST`
> - **Headers**: `Content-Type: application/json`
> - **Request body**: `{"query":"{ healthCheck }"}`

### Alternatif: UptimeRobot

<https://uptimerobot.com> → **New monitor** → *HTTP(s)*, URL
`https://sanal-yayinevi.onrender.com/healthz`, aralık 5 dakika. Kesinti
bildirimi de gönderir. Ücretsiz planının ticari kullanım koşullarını kullanmadan
önce kontrol edin.

## Neden "Google ile giriş" denemesi kullanılmadı

Render için uygulamaya giriş yapmak ile `/healthz`'e basit bir GET atmak
**aynı etkiyi** yapar: ikisi de yalnızca bir gelen HTTP isteğidir. Giriş denemesini
otomatikleştirmek ise:

- Google hesap bilgisini bir dış serviste saklamayı gerektirir,
- Google'ın bot korumasına ve CSRF çerezlerine takılır,
- giriş rate-limit kovalarını, oturum kayıtlarını ve kullanıcı istatistiklerini
  sahte trafikle doldurur.

Ayrıca giriş sayfası Vercel'dedir; sayfayı açmak tek başına Render'a istek
göndermez. Bu yüzden basit sağlık isteği hem daha güvenli hem daha güvenilirdir.

## Kontrol

- Render **Logs** ekranında sunucu açılırken `Keep-alive etkin: 10 dakikada bir
  sanal-yayinevi.onrender.com/healthz` satırı görünmelidir.
- `Keep-alive isteği başarısız` satırları sürekli görünüyorsa sunucu kendi
  adresine ulaşamıyordur; dış servis yine de sunucuyu ayakta tutar.
- Render **Events** ekranında "spun down" kaydı artık görünmemelidir. Görünürse
  dış servisin çalıştığını kontrol edin.
- İsteğe bağlı: Render **Settings → Health Check Path** değeri `/healthz` yapılabilir.
  Render'ın kendi sağlık kontrollerinin uykuyu engellediği belgelenmemiştir; bu
  ayar yalnızca takılan sunucunun yeniden başlatılmasını sağlar.
