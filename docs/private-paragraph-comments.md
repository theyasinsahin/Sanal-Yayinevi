# Özel paragraf yorumları ve sürprizbozan işareti

Dal: `feature/private-comments`

## Davranış

- Paragraf yorumu yazarken **Herkes** veya **Özel (ben ve seçtiklerim)** seçilir. Özelde takip edilenlerden en fazla 10 kişi seçilir (ortak kişi seçici). Kimse seçilmezse yorumu yalnız yazan görür. Seçim sonraki yorum için de kalır.
- Yorum **Sürprizbozan içeriyor** diye işaretlenebilir. Okurlara "Göstermek için tıkla" düğmesinin arkasında gelir, yazarı doğrudan görür.
- Özel yorumda yazar kimlerin gördüğünü, seçilen kişi "Seninle paylaşıldı" notunu görür. Kitabın yazarı dahil başka kimse göremez.

## Sızıntı önlemleri

- Aynı görünürlük süzgeci (`commentVisibility`) hem yorum listesine hem **sayaçlara** uygulanır. Özel yorum, görmeyen birine sayı olarak bile yansımaz.
- Seçilen kişiyle yazar arasında engel varsa (iki yönde de) özel yorum o kişiden gizlenir.
- Beğenmek de görünürlüğe bağlıdır: göremeyen kişi özel yorumu beğenemez.
- Özel yorumdaki `@etiket` yalnız yorumu görebilen kişilere bildirim gönderir.
- Eski yorumlar (alanları olmayanlar) herkese açık sayılır, taşıma gerekmez.
- Engelleme yalnız özel paylaşımları etkiler; açık yorumlar, mesajlar ve takip istekleri bu PR'da değişmedi.
