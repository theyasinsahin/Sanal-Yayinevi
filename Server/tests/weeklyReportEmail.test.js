import { weeklyReportEmail } from '../src/emails/weeklyReport.js';

const sample = {
  weekStart: new Date('2027-01-04T00:00:00+03:00'), imageUrl: 'https://api.example.test/api/reports/belirtec.png', reportUrl: 'https://example.test/karne/2027-01-04', unsubscribeUrl: 'https://api.example.test/api/reports/unsubscribe?token=belirtec', baseUrl: 'https://example.test',
  data: { minutes: 1240, books: 3, chapters: 12, activeDays: 5, streak: 9, points: 1300, genres: [{ name: 'Roman', minutes: 1000 }, { name: 'Şiir', minutes: 240 }], badges: [{ name: 'Kitap Kurdu', icon: '📚' }], near: [{ name: 'Sohbet Sever', icon: '🗨️', remaining: 2, unit: 'yorum' }], topLine: { text: 'Gece <b>uzundu</b>', bookTitle: 'Fener', people: 2 } },
  previous: { minutes: 1000, chapters: 10, activeDays: 4, points: 1010 }, suggestions: [{ title: 'Kıyı & Deniz', author: 'Selin Yazar', url: 'https://example.test/book-detail/1' }],
};
const quiet = { ...sample, data: { ...sample.data, minutes: 0, books: 0, chapters: 0, activeDays: 0, streak: 0, points: 15, genres: [], topLine: null }, suggestions: [] };

test('the plain text of a full and of a short week', () => {
  expect(weeklyReportEmail(sample).text).toMatchSnapshot('okuma haftası');
  expect(weeklyReportEmail(quiet).text).toMatchSnapshot('okumasız hafta');
});
test('the HTML of a full week', () => { expect(weeklyReportEmail(sample).html).toMatchSnapshot(); });

test.each([['full', sample], ['short', quiet]])('the %s week escapes texts, offers a way out and never sells anything', (_, values) => {
  const { html, text, subject } = weeklyReportEmail(values);
  expect(html).not.toContain('<b>uzundu');
  for (const body of [html, text]) {
    expect(body).toContain('unsubscribe?token=belirtec');
    expect(`${subject} ${body}`).not.toMatch(/paket|abone ol|indirim|kampanya|fiyat|₺|\bTL\b|satın/iu);
  }
});
test('says how the week compares', () => {
  const intro = minutes => weeklyReportEmail({ ...sample, previous: { minutes } }).text;
  expect(intro(1000)).toContain('Önceki haftadan 240 dakika fazla.');
  expect(intro(1300)).toContain('Önceki haftadan 60 dakika az.');
  expect(intro(1240)).toContain('Önceki haftayla aynı.');
});
