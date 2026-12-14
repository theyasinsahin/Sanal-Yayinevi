// Bootstrap definitions shared by local initialization and the explicit badge CLI.
// Badges counting the same stat form a ladder: only the highest earned one is shown (services/badgeTiers.js).
// Seeding never changes existing rows; `npm run badges:sync` brings name/description/icon of live rows in line.
export const badgeSeed = [
  { key: 'first_comment', name: 'İlk Söz', description: 'Bir kitaba ilk yorumunu yazdın.', icon: '💬', condition: { stat: 'commentsCreated', threshold: 1 } },
  { key: 'comments_15', name: 'Sohbet Sever', description: 'Kitaplara 15 yorum yazdın.', icon: '🗨️', condition: { stat: 'commentsCreated', threshold: 15 } },
  { key: 'comments_50', name: 'Sohbetin Ruhu', description: 'Kitaplara 50 yorum yazdın.', icon: '🗣️', condition: { stat: 'commentsCreated', threshold: 50 } },
  { key: 'first_quote', name: 'İlk Alıntı', description: 'Bir kitaptan ilk alıntını kaydettin.', icon: '✂️', condition: { stat: 'quotesCreated', threshold: 1 } },
  { key: 'quotes_10', name: 'Alıntı Avcısı', description: '10 alıntı kaydettin.', icon: '📜', condition: { stat: 'quotesCreated', threshold: 10 } },
  { key: 'reposts_5', name: 'Paylaşımcı', description: '5 alıntıyı yeniden paylaştın.', icon: '🔁', condition: { stat: 'repostsCreated', threshold: 5 } },
  { key: 'reading_100', name: 'Okur', description: "Betik'te toplam 100 dakika okudun.", icon: '⏱️', condition: { stat: 'minutesRead', threshold: 100 } },
  { key: 'reading_500', name: 'Kitap Kurdu', description: "Betik'te toplam 500 dakika okudun.", icon: '📚', condition: { stat: 'minutesRead', threshold: 500 } },
  { key: 'first_publish', name: 'Yazar', description: 'İlk kitabını yayınladın.', icon: '✍️', condition: { stat: 'booksPublished', threshold: 1 } },
  { key: 'chapters_5', name: 'Üretken Yazar', description: 'Kitaplarına 5 bölüm ekledin.', icon: '📑', condition: { stat: 'chaptersAdded', threshold: 5 } },
];
