const { test, expect } = require('@playwright/test');
const { at, clearOfHeader, fits, mockServer, typed } = require('./publishing-fixtures.cjs');

const reader = typed('User', { id: 'reader', username: 'okur', fullName: 'Test Okur', email: 'reader@example.test', role: 'USER', profilePicture: '' });
const READER = ['READER_UNDERLINE', 'READER_QUOTE_NOTEBOOK', 'READER_WEEKLY_REPORT', 'READER_GOALS', 'READER_THEMES'];
const LINE = 'Bir fener bekçisi her gece denize bakar ve kimsenin duymadığı sesleri defterine yazardı.';
const chapter = typed('Chapter', { id: 'c1', title: 'Fener', content: `<p>${LINE} Sabah olunca defteri kapatır, limana inerdi.</p><p>Limanda onu bekleyen kimse yoktu.</p>`, pageCount: 1, wordCount: 30, isHidden: false, canReadContent: true, accessStatus: 'READABLE', scheduledAt: null, music: null });
const book = typed('Book', { id: 'book', publicPath: '/kitap/fener', title: 'Fener Bekçisi', kind: 'DIGITAL', status: 'WRITING', publicationStatus: null, authorId: 'author', author: typed('User', { id: 'author', username: 'yazar', fullName: 'Test Yazar', profilePicture: '' }),
  format: null, genres: [], classificationTags: [], narrativeFeatures: [], targetAudience: null, contentWarnings: [], classificationStatus: 'COMPLETE', chapters: [chapter] });
const features = typed('AppFeatures', { subscriptions: true, weeklyReport: true, aiRecommendations: false, yearInReview: false, roadmap: false });
const answers = (rights, extra = {}) => {
  let look = null; const me = () => ({ me: typed('User', { id: 'reader', entitlements: rights, readerAppearance: look }) });
  return { ResolvePublicRoute: () => ({ resolvePublicRoute: typed('PublicRoute', { id: 'book', path: book.publicPath, chapterId: null }) }), GetBookReaderData: () => ({ getBookById: book }), GetReadingChapter: () => ({ getReadingChapter: chapter }),
    IncrementBookViews: () => ({ incrementBookViews: typed('Book', { id: 'book', publicPath: book.publicPath, stats: typed('BookStats', { views: 1 }) }) }), GetBookmark: () => ({ getBookmark: null }), GetReadingProgress: () => ({ getReadingProgress: null }),
    SaveReadingProgress: values => ({ saveReadingProgress: typed('ReadingProgress', { id: 'p', lastChapterId: values.chapterId, completedChapters: [], isCompleted: false, lastReadAt: at }) }),
    GetParagraphCommentCounts: () => ({ getParagraphCommentCounts: [] }), CheckQuoteExists: () => ({ checkQuoteExists: typed('QuoteCheck', { exists: false, quote: null }) }), MyCommentedChapters: () => ({ myCommentedChapters: [] }),
    GetSharedHighlights: () => ({ getSharedHighlights: [] }), SearchFollowedPeople: () => ({ searchFollowedPeople: [] }), MyEntitlements: me, ReaderAppearance: me,
    UpdateReaderAppearance: ({ appearance }) => { look = typed('ReaderAppearance', appearance); return { updateReaderAppearance: typed('User', { id: 'reader', readerAppearance: look }) }; }, ...extra };
};
const selectLine = page => page.locator('.paragraph-content p').first().evaluate((node, length) => {
  const range = document.createRange(); range.setStart(node.firstChild, 0); range.setEnd(node.firstChild, length);
  getSelection().removeAllRanges(); getSelection().addRange(range); document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
}, LINE.length);
const openMenu = async page => { const menu = page.getByRole('button', { name: /^Bölümler/ }).first(); if (await menu.isVisible()) await menu.click(); };

test('without the package the friend underline names the package instead of failing silently', async ({ page }, testInfo) => {
  await mockServer(page, reader, answers([]));
  await page.goto('/kitap/fener/oku'); await selectLine(page);
  await page.getByRole('button', { name: 'Arkadaşa çiz' }).click();
  await expect(page.getByRole('complementary', { name: 'Paket gerekiyor' })).toContainText('Okur ve Betik Yerlisi');
  const color = (await page.locator('.entitlement-card p').first().evaluate(node => getComputedStyle(node).color)).match(/[\d.]+/g).slice(0, 3).map(Number);
  expect(Math.max(...color)).toBeLessThan(120);
  await fits(page); await page.screenshot({ path: testInfo.outputPath('cizgi-kilidi.png') });
});

test('with the package a line is kept for oneself and the page takes the chosen look', async ({ page }, testInfo) => {
  const calls = await mockServer(page, reader, answers(READER, { CreateSharedHighlight: () => ({ createSharedHighlight: typed('SharedHighlight', { id: 'l1', mine: true, recipients: [] }) }) }));
  await page.goto('/kitap/fener/oku'); await selectLine(page);
  await page.getByRole('button', { name: 'Arkadaşa çiz' }).click(); await page.getByRole('button', { name: 'Yalnız kendime çiz' }).click();
  await expect(page.getByText('Satırın altını kendin için çizdin.')).toBeVisible();
  expect(calls.find(call => call.operationName === 'CreateSharedHighlight').variables).toMatchObject({ chapterId: 'c1', recipientIds: [] });
  await openMenu(page); await page.getByText('Okuma görünümü').click();
  for (const [name, attribute, value] of [['Sepya', 'background', 'sepia'], ['Libre Baskerville', 'font', 'baskerville'], ['Dar', 'width', 'narrow']]) {
    await page.locator('.reader-look').getByText(name, { exact: true }).click(); await expect(page.locator('html')).toHaveAttribute(`data-reader-${attribute}`, value);
  }
  expect(await page.locator('.paragraph-content p').first().evaluate(node => getComputedStyle(node).fontFamily)).toContain('Libre Baskerville');
  await page.waitForFunction(() => document.fonts.check('18px "Libre Baskerville"'));
  await fits(page); await page.screenshot({ path: testInfo.outputPath('gorunum.png') });
  await page.goto('/defterim'); await expect(page.locator('html')).not.toHaveAttribute('data-reader-background', /.*/);
});

test('the notebook and the weekly report fit the screen', async ({ page }, testInfo) => {
  const entry = values => typed('NotebookEntry', { id: 'n1', source: 'LINE', sourceId: 'l1', text: LINE, note: 'Kitabın bütün havası bu satırda.', bookId: 'book', bookTitle: 'Fener Bekçisi', authorName: 'Test Yazar', chapterId: 'c1', chapterTitle: 'Fener', collectionIds: ['k1'], collectedAt: at, ...values });
  const report = typed('WeeklyReport', { week: '2026-12-21', minutes: 345, books: 2, chapters: 9, activeDays: 5, streak: 12, points: 80, hasActivity: true, imageUrl: 'http://127.0.0.1:5001/api/reports/a.png', genres: [typed('RecapGenre', { name: 'Roman', minutes: 245 }), typed('RecapGenre', { name: 'Bilim Kurgu', minutes: 100 })],
    topBooks: [typed('RecapBook', { bookId: 'book', title: 'Fener Bekçisi', minutes: 245 })], badges: [typed('RecapBadge', { name: 'Gece Okuru', icon: '🌙' })], near: [typed('RecapNearBadge', { name: 'Yüz Bölüm', icon: '📚', remaining: 4, unit: 'bölüm' })],
    topLine: typed('RecapLine', { text: LINE, bookId: 'book', bookTitle: 'Fener Bekçisi', people: 3 }), previous: typed('WeeklyComparison', { minutes: 300, chapters: 9, activeDays: 6, points: 20 }) });
  await mockServer(page, reader, answers(READER, {
    Notebook: () => ({ notebook: typed('NotebookPage', { total: 2, page: 1, pages: 1, size: 2, writable: true, items: [entry(), entry({ id: 'n2', sourceId: 'q1', source: 'QUOTE', note: '', collectionIds: [] })] }), notebookCollections: [typed('NotebookCollection', { id: 'k1', name: 'Deniz', count: 1 })] }),
    WeeklyReportPage: () => ({ weeklyReportWeeks: ['2026-12-21', '2026-12-14'], weeklyReport: report }) }));
  await page.goto('/defterim'); await page.getByRole('button', { name: /^Notu düzenle/ }).first().click(); await expect(page.getByLabel('Notun')).toHaveValue('Kitabın bütün havası bu satırda.');
  await fits(page); await clearOfHeader(page); await page.screenshot({ path: testInfo.outputPath('defter.png'), fullPage: true });
  await page.goto('/karne'); await expect(page.getByRole('heading', { level: 1 })).toHaveText('21 - 27 Aralık 2026');
  await fits(page); await clearOfHeader(page); await page.screenshot({ path: testInfo.outputPath('karne.png'), fullPage: true });
});

test('goals stand on the own activity tab', async ({ page }, testInfo) => {
  await mockServer(page, reader, answers(READER, {
    GetUserById: () => ({ getUserById: typed('User', { ...reader, followStatus: 'NONE', blockedByMe: false, canViewProfile: true, canViewLibrary: true, canViewFollowList: true, canMessage: false, isSearchIndexable: true, weeklyWritingWords: 0, bundleBadge: false, packageFrame: null, usernameChangeAvailableAt: null,
      privacySettings: null, notificationSettings: null, authorSettings: null, usersBooks: [], bio: '', contactDetails: [], createdAt: at, followers: [], following: [] }) }),
    GetQuotesByUser: () => ({ getQuotesByUser: [] }), GetProfileSavedBooks: () => ({ getUserById: typed('User', { id: 'reader', savedBooks: [] }) }), GetFollowedBooks: () => ({ getFollowedBooks: [] }), GetUserBadges: () => ({ getUserBadges: [] }),
    ReaderTools: () => ({ appFeatures: features, me: typed('User', { id: 'reader', entitlements: READER }) }),
    ReadingGoals: () => ({ readingGoals: [typed('ReadingGoal', { id: 'g1', period: 'WEEKLY', kind: 'MINUTES', target: 120, value: 90, periodEndsAt: '2026-12-27T21:00:00.000Z', endsAt: null, measurable: true, past: [] })] }) }));
  await page.goto('/profile?sekme=activity'); await expect(page.getByRole('progressbar', { name: 'Haftalık 120 dakika' })).toBeVisible();
  await page.getByRole('button', { name: 'Hedef ekle' }).click(); await fits(page);
  await page.locator('#profile-panel').screenshot({ path: testInfo.outputPath('hedefler.png') });
});
