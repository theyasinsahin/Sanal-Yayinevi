# İçerik denetimi

Herkese açık metinler kaydedilirken sözlük ve kişisel bilgi denetiminden geçer. Kullanıcılar içerik şikayet edebilir, yöneticiler karar verir, yazar karara itiraz edebilir. İsteğe bağlı yapay zekâ denetimi yeni ve değişen metinlere arka planda ikinci kez bakar.

## Ne denetlenir
| Metin | Kayıt sırasında | İncelemede görünür mü |
| --- | --- | --- |
| Yorum, paragraf yorumu, alıntı, alıntı yorumu, oda yazısı, basılı kitap değerlendirmesi | Sözlük ve kişisel bilgi | Hayır, yalnızca yazan ve yöneticiler görür |
| Kitap bilgileri, oda adı, profil yazısı | Sözlük ve kişisel bilgi | Evet |
| Ad soyad | Yalnızca sözlük | Evet |
| Yayımlanan bölüm | Kurguya uygun gevşek kurallar | Evet; tek istisna aşağıda |

Özel mesajlar, özel notlar ve herkese açık olmayan odalar taranmaz. Bir mesaj yalnızca konuşmanın tarafı şikayet ederse incelemeye girer.

## Kararlar
- **Engelleme:** Ağır hakaret, tehdit ve benzeri açık durumlar kaydedilmez (`CONTENT_BLOCKED`).
- **Bekletme:** Orta düzey bulgular `moderationState: HELD` ile saklanır ve vaka açılır. Aynı metin için ikinci bekletme açılmaz.
- **Kişisel bilgi:** Telefon, e-posta, TC kimlik numarası, IBAN gibi diziler bulunursa kullanıcıya sorulur (`PERSONAL_INFO_CONFIRM`); onaylarsa gizlenerek yayımlanır.
- **Kurgu:** Bölümler dili yüzünden otomatik kaldırılmaz. Yazara içerik uyarısı önerilir. Sözlükteki en ağır ifade bölümü reddeder; yapay zekânın çocuklara yönelik ciddi cinsel içerik bulgusu ise bölümü yönetici karar verene kadar gizler.
- **Şikayet:** Farklı kişilerden gelen yeterli şikayet kısa metni bekletir. Şikayet bölümü, kitabı veya profili hiçbir zaman kendiliğinden gizlemez.
- **Kaldırma:** `moderateVisibility` ve `AdminAudit` üzerinden yapılır; ayrı bir silme yolu yoktur.
- **İtiraz:** Yazar süre içinde bir kez itiraz eder. İtirazı ilk kararı veren yönetici inceleyemez; tek yönetici varsa inceleyebilir.

Bekletilen içerik her okuma noktasında `Server/src/utils/moderationVisibility.js` süzgeciyle gizlenir. Yeni bir okuma noktası eklerken süzgeci ve `tests/moderationVisibility.test.js` içine testini ekleyin.

## Yapay zekâ denetimi
Yalnızca `AI_MODERATION_ENABLED=true` iken çalışır. Kısa metinler toplu, bölümler metin bir süre değişmeyince gönderilir. Profil bilgileri hiç gönderilmez. Metindeki kişisel bilgiler ve bahsetmeler maskelenir; metnin içindeki talimatlar veri olarak işlenir. Sağlayıcı bir metni okumayı reddederse yönetici incelemesi açılır. Kullanıcı kaydederken sağlayıcı beklenmez.

## Ortam değişkenleri
| Değişken | Varsayılan | Anlamı |
| --- | --- | --- |
| `AI_MODERATION_ENABLED` | kapalı | Yapay zekâ denetimi. Sözlük, şikayet ve itiraz bundan bağımsızdır. |
| `MODERATION_REPORTS_TO_HOLD` | 3 | Kısa metni bekleten farklı şikayetçi sayısı |
| `MODERATION_APPEAL_DAYS` | 14 | İtiraz süresi |
| `MODERATION_EVIDENCE_DAYS` | 180 | Vaka metni kopyasının saklanma süresi; karar geçmişi kalır |
| `MODERATION_HOLD_CONFIDENCE` | 0,7 | Yapay zekâ bulgusunun metni bekletmesi için gereken güven |
| `MODERATION_REVIEW_CONFIDENCE` | 0,4 | Bulgunun yöneticiye gitmesi için gereken güven |
| `MODERATION_TEXT_SCAN_WAIT_SECONDS` | 120 | Kısa metinlerin toplanma süresi |
| `MODERATION_CHAPTER_SCAN_WAIT_MINUTES` | 10 | Bölümün değişmeden beklemesi gereken süre |

Ayarlar `Server/src/config/aiAndModeration.js` içindedir. Ortak yapay zekâ ayarları [ön değerlendirme](manuscript-review.md#ortak-yapay-zekâ-ayarları) belgesindedir.

## Doğrulama
```sh
cd Server
NODE_OPTIONS=--experimental-vm-modules npx jest tests/moderation
cd ../Client
CI=true npm test -- --watchAll=false Moderation
npx playwright test moderation --trace off
```

## Bilinen sınırlar
- Eski metinler toplu taranmaz; yalnızca yeni ve değişen metinler denetlenir.
- Sözlük Türkçe ağırlıklıdır ve alaycı veya dolaylı saldırıları yakalayamaz.
- Mobil uygulama karar ve itiraz sayfasını web sitesinde açar.
- Yapay zekâ denetiminin doğruluğu ve maliyeti gerçek anahtarla ölçülmedi.
- `TODO(KVKK)`: Şikayet, itiraz, 180 günlük kanıt ve sağlayıcıya aktarım bilgilendirmesi. Liste [ön değerlendirme](manuscript-review.md#kvkk-için-gerekenler) belgesindedir.
