# Rozetler

## Kademeler

Aynı istatistiği (`condition.stat`) sayan rozetler bir merdiven oluşturur. Kullanıcıya yalnız en yüksek eşikli kazanılmış rozet gösterilir:

- Yorum: İlk Söz (1) → Sohbet Sever (15) → Sohbetin Ruhu (50)
- Alıntı: İlk Alıntı (1) → Alıntı Avcısı (10)
- Okuma: Okur (100 dk) → Kitap Kurdu (500 dk)

Kurallar:

- Alt rozet silinmez, yalnız gizlenir; `earnedAt` geçmiş olarak kalır. Bu yüzden eski kullanıcılar için veri taşıma gerekmez.
- Aynı anda birden çok eşik aşılırsa (ör. 90 → 510 dakika) alt rozetler sessizce kaydedilir, yalnız en yüksek için bildirim gider.
- Merdiven `condition.stat` değerinden türetilir; yönetim panelinden aynı istatistik için eklenen yeni rozet otomatik katılır.
- Farklı istatistikler birbirini gizlemez (yorum, alıntı, okuma, yayın ve bölüm ayrı).

Kod: `Server/src/services/badgeTiers.js` (okuma), `Server/src/services/scoreAwards.js` (kazanma).

## Metinleri canlıya almak

Tohum (`npm run seed:badges`) yalnız eksik rozetleri ekler, var olanları değiştirmez. Ad, açıklama ve ikonu seed ile eşitlemek için:

```bash
npm --prefix Server run badges:sync              # yalnız farkları listeler, yazmaz
npm --prefix Server run badges:sync -- --apply   # uygular
```

Yalnız `name`, `description`, `icon` güncellenir; eşik, istatistik, anahtar ve kazanılmış rozetlere dokunulmaz. Bağlandığı veritabanı `MONGODB_URI` ile belirlenir: canlıda çalıştırmadan önce önce dry-run çıktısını kontrol edin.
