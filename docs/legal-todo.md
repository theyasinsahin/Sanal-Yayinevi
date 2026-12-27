# Hukuk, KVKK ve muhasebe için bekleyenler

Koddaki metinler yer tutucudur. Aşağıdakiler tamamlanmadan ilgili bayrak üretimde açılmamalıdır. Metin değişince `Server/src/config/legalVersions.js` (ön değerlendirmede `consentText.js`) içindeki sürüm artırılır; eski onaylar kendi sürümleriyle kalır.

## `TODO(HUKUK)`

| Metin | Yeri | Bekleyen bayrak |
| --- | --- | --- |
| Ön bilgilendirme formu, mesafeli satış sözleşmesi, abonelik koşulları | `config/legalVersions.js`, kullanım koşulları (web ve mobil) | `SUBSCRIPTIONS_ENABLED` |
| Öğrenci doğrulaması bitince normal fiyata geçiş: sözleşmedeki maddesi ve bildirim süresi (kodda 30 gün önce) | `config/legalVersions.js` | `SUBSCRIPTIONS_ENABLED` |
| Cayma hakkı istisnası onayı (md. 15/ğ) | `config/legalVersions.js` | `SUBSCRIPTIONS_ENABLED` |
| 13 (kayıt), 18 (satın alma, profilleme, yayınevine talep) yaş kuralları | kullanım koşulları | `SUBSCRIPTIONS_ENABLED` |
| Yayınevi ortaklık sözleşmesi özeti, teklif ve komisyon koşulları | `legalDocuments.js` | `PUBLISHER_OFFERS_ENABLED` |
| Yazara imza öncesi kontrol listesi | `BeforeSigning.jsx` | `PUBLISHER_OFFERS_ENABLED` |

## `TODO(KVKK)`

| Konu | Bekleyen bayrak |
| --- | --- |
| Doğum tarihinin amacı ve saklanması | Yayına çıkış (kayıtta zorunlu) |
| Yazarın adlı okur listesinde ad, okunan bölüm, bitirme ve son okuma tarihi | Yayına çıkış |
| Öğrenci e-postası; iyzico'ya aktarılan müşteri bilgisi (iyzico kimlik no, telefon ve şehir alanı istiyor) | `SUBSCRIPTIONS_ENABLED` |
| Profildeki paket çerçevesi: hangi paketin alındığı herkese görünür, üye gizleyebilir | `SUBSCRIPTIONS_ENABLED` |
| Günlük okuma kaydı ve 14 ay saklama | `READING_HISTORY_ENABLED` |
| Haftalık karne ve 13 ay saklama; e-postanın hukuki dayanağı | `WEEKLY_REPORT_ENABLED` |
| Yılın özetinin hesap boyunca saklanması | `YEAR_IN_REVIEW_ENABLED` |
| Kişisel öneri: profilleme amacı, yurt dışına aktarım, açık rıza metni | `AI_RECOMMENDATIONS_ENABLED` |
| Yazar dosyasının yayınevine aktarımı: aydınlatma ve açık rıza | `PUBLISHER_OFFERS_ENABLED` |
| Yayınevi yazışmalarının 24 ay saklanması | `PUBLISHER_OFFERS_ENABLED` |
| Ön değerlendirme onayı, okur analizi, içerik denetimi | [Ayrı liste](manuscript-review.md#kvkk-için-gerekenler) |
| Kaldırılan basım fonundan kalan kayıtların süresi | Yok, karar bekliyor |

## `TODO(MUHASEBE)`

- E-fatura ya da e-arşiv kesimi; bireysel müşteride kimlik numarası gerekip gerekmediği
- Abonelik ödemesi ve başarı payı kayıtlarının saklama süresi
- Elle yapılan iadelerin kaydı ve başarı payının faturası
