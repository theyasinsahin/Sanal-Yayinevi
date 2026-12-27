# Yayınevi teklif sistemi

Betik yazar ile yayınevini tanıştırır ve veri sağlar. Para toplamaz, sözleşmeye taraf olmaz. İki yön vardır: yazar anlaşmalı yayınevinden teklif ister, yayınevi kitaba görüşme teklifi götürür. Bayrak: `PUBLISHER_OFFERS_ENABLED` (varsayılan kapalı). Sınırlar ve izin verilen adımlar `Server/src/config/publishing.js` içindedir.

## Yayınevi kuruluşu

- Yönetici `/admin/publishers` ekranında ekler: ad, tanıtım, türler, eşik (100-300, varsayılan 200), yanıt süresi, üyeler, ortaklık. Her işlem gerekçesiyle `AdminAudit`'e yazılır.
- Üyeler `PUBLISHER` rolündedir; bir kişi tek yayınevindedir. Yayınevi yalnızca fiyat tablosunu ve anlaşma şablonlarını düzenler.
- Fiyat tablosunun her kaydı yeni bir sürümdür ve geçerlilik tarihi taşır. Ortak olmak için en az bir "yayınevi masrafı üstlenir" (`TRADITIONAL`) şablonu gerekir.

## Yazardan yayınevine (Yazar paketi)

1. **Hesaplayıcı:** Ebat, sayfa, kâğıt, kapak ve adet seçilir. Yalnızca tablodaki değerler kullanılır, ara değer uydurulmaz. Sonuçta "tahmini, bağlayıcı değil" ve tablonun tarihi yazar.
2. **Koşullar:** Kitap tamamlanmış ve yayında, telif sorunu yok, "basılmasını istiyorum" sayısı seçilen yayınevinin eşiğine ulaşmış, yazar 18 yaşında.
3. **Onay:** Yazar her yayınevi için dosya aktarımını ayrıca onaylar; onayın sürümü saklanır. Dosyada özet, en çok 3 örnek bölüm, okur sayısı, bitirme oranı ve talep sayısı vardır. Okur kimliği yoktur; 5 okurun altında oran boş kalır.
4. **Durumlar:** `SENT → VIEWED → REPLIED → CONTACT_SHARED → CLOSED` ya da `DECLINED`. İletişim bilgisi yalnızca yazar paylaşınca açılır.

## Yayınevinden yazara (almak ücretsiz)

- Portaldaki keşif, tamamlanmış ve yayındaki kitapları türe göre süzer; ilgi, bitirme oranı ve yeniliğe göre sıralar. Sayılar saatte bir yenilenir. El yazması raporu yalnızca yazar açtıysa görünür.
- Teklif, telif oranı, avans, baskı adedi, hak süresi, e-kitap hakkı ve not içerir; 3-90 gün geçerlidir. Yayınevinin bir kitaba aynı anda tek etkin teklifi olur, günde en çok 20 teklif gönderir.
- `SENT → VIEWED → ACCEPTED_FOR_TALKS / DECLINED / EXPIRED / WITHDRAWN`. Kabul yalnızca görüşmeyi açar.
- Yazar, Ayarlar'dan teklif almayı kapatabilir ya da bir yayınevini engelleyebilir. Yayınevine bütün engellerde aynı cümle döner; neden sızmaz.

## Anlaşma ve başarı payı

Yayınevi "anlaşma imzalandı" der, yazar onaylar. Onaydan sonra ortaklık kuralına göre `SuccessFee` kaydı oluşur; kural girilmemişse anlaşma yönetici listesinde bekler. Yazarın masrafa katıldığı anlaşmada varsayılan `WAIVED`'dır. Ödeme Betik'te işlenmez; yönetici durumu `/admin/success-fees` ekranında elle değiştirir.

## Gizlilik

- `tests/offerPrivacy.test.js` yayınevine giden yanıtları okur kimliği, e-posta ve özel içerik için tarar.
- Yönetici tarafları ve durumu görür; dosyanın içini ve yazışmayı görmez.
- Metinler içerik denetiminden geçer. Kapanan talep ve tekliflerin yazışması 24 ay sonra silinir.

## Ekranlar

Web: yazar panelinde "Yayınevi" sekmesi, `/publisher` portalı, yönetim ekranları, `/imza-oncesi` kontrol listesi (taslak). Mobil: yazar talep ve tekliflerini görür, kabul eder ya da reddeder; portal yalnızca webdedir.

## Doğrulama

```powershell
npm.cmd --prefix Server run test:ci -- tests/publishers.test.js tests/printEstimate.test.js tests/offer tests/publisherDiscovery.test.js tests/publisherOffers.test.js tests/successFees.test.js
npm.cmd --prefix Client run test:ci -- Publishing PublisherPortal Publishers
npm.cmd --prefix Client run test:e2e -- author-offer-request.spec.cjs publisher-offer.spec.cjs publisher-portal.spec.cjs
```

## Bilinen sınırlar

Fiyat tablosu elle girilir. Sayfa önerisi kelime sayısından kaba bir tahmindir. Rol verilen kişinin yayınevine de üye yapılması gerekir. Bekleyen hukuki metinler: [liste](legal-todo.md).
