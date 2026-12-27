const { test, expect } = require('@playwright/test');
const { clearOfHeader, fits, mockServer, typed } = require('./publishing-fixtures.cjs');

const user = typed('User', { id: 'reader', username: 'okur', fullName: 'Test Okur', email: 'reader@example.test', role: 'USER', profilePicture: '' });
const review = typed('YearInReview', { year: 2027, through: '2027-12-25T21:00:00.000Z', final: false, hasActivity: true, minutes: 12480, books: 14, chapters: 163, finishedBooks: 6, activeDays: 214, longestStreak: 41, points: 3120,
  imageUrl: 'http://127.0.0.1:5001/api/reports/yil/x/okur.png', authorImageUrl: 'http://127.0.0.1:5001/api/reports/yil/x/yazar.png',
  genres: [['Roman', 7200], ['Şiir', 3100], ['Bilimkurgu ve Fantastik', 2180]].map(([name, minutes]) => typed('RecapGenre', { name, minutes })), topBooks: [typed('RecapBook', { bookId: 'book', title: 'Fener Bekçisi', minutes: 1900 }), typed('RecapBook', { bookId: null, title: 'Kıyı', minutes: 900 })],
  badges: [typed('RecapBadge', { name: 'Gece Okuru', icon: '🌙' })], topLine: typed('RecapLine', { text: 'Bir fener bekçisi her gece denize bakar ve kimsenin duymadığı sesleri defterine yazardı.', bookId: 'book', bookTitle: 'Fener Bekçisi', people: 3 }),
  quotes: [typed('YearQuote', { text: 'Deniz susunca liman konuşur.', bookId: 'book', bookTitle: 'Fener Bekçisi', likes: 12 })], author: typed('AuthorYear', { chapters: 9, readers: 240, finished: 31 }) });

test('the year fits the screen without a package', async ({ page }, testInfo) => {
  await mockServer(page, user, { YearInReviewPage: () => ({ yearInReviewYears: [2027], yearInReview: review }) });
  await page.goto('/yilin/2027');
  await expect(page.getByRole('heading', { name: '2027 okuma yılın' })).toBeVisible();
  await expect(page.getByText('240 kişi')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Okur kartını indir' })).toBeEnabled();
  await expect(page.getByRole('complementary', { name: 'Paket gerekiyor' })).toHaveCount(0);
  await fits(page); await clearOfHeader(page);
  await page.screenshot({ path: testInfo.outputPath('year.png'), fullPage: true });
});
