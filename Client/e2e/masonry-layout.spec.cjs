const { test, expect } = require('@playwright/test');

const user = { __typename: 'User', id: 'author', username: 'okur', fullName: 'Okur Yazar', profilePicture: '' };
const book = { __typename: 'Book', id: 'book', publicPath: '/kitap/kitap', title: 'Demir Almış Beyin', imageUrl: '', kind: 'DIGITAL', authorId: user.id };
const long = 'Uyandığımda bir süre uyuma numarası yaptım. Canım sıkılınca gözlerimi yavaşça araladım ve odada gezdirdim. '.repeat(4);
const quotes = [long, 'Değiştirebilir ki…', 'Yağmurlu bir kasım sabahıydı.', 'Kısa.', long, 'Gözlerini açtığında güneşin ışıkları camdan sızıyordu.', 'Bir satır.'].map((text, index) => ({
  __typename: 'Quote', id: `quote-${index}`, text, note: '', visibility: 'PUBLIC', chapterTitle: 'Bölüm', chapterIndex: 0, pageNumber: null,
  likedBy: [], isRepost: false, repostComment: '', repostedBy: [], createdAt: '2026-11-01T12:00:00.000Z', isSpoiler: false, user, book, originalQuote: null, commentCount: 0,
}));
const sessions = ['Haydi dökülün', long, 'Sizden bu oda altında şemsiye betimlemenizi istiyorum', ''].map((description, index) => ({
  __typename: 'Session', purpose: 'ROOM', id: `room-${index}`, publicPath: `/oturum/oda-${index}`, title: `Oda ${index}`, coverImageUrl: '', description, type: index === 2 ? 'FOLLOWERS_ONLY' : index % 2 ? 'OPEN' : 'PRIVATE',
  tags: index === 1 ? ['kitap', 'fikir'] : [], isActive: true, participantCount: 3, createdAt: '2026-11-01T12:00:00.000Z', createdBy: user, viewerCanEnter: index !== 2, participants: [],
}));
const profile = { ...user, email: '', role: 'USER', bio: '', usersBooks: [], followers: [], following: [], followStatus: 'NONE', canViewProfile: true, canViewLibrary: true,
  canViewFollowList: true, canMessage: false, isSearchIndexable: true, weeklyWritingWords: 0, bundleBadge: false, packageFrame: null, privacySettings: null, notificationSettings: null, authorSettings: null, createdAt: '2026-11-01T12:00:00.000Z' };

test.beforeEach(async ({ page }) => {
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.hostname === '127.0.0.1' && url.port === '3100') return route.continue();
    if (url.hostname !== '127.0.0.1' || url.port !== '5001') return route.abort();
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const data = {
      GetQuotesFeed: { getQuotesFeed: quotes }, GetSessions: { getSessions: sessions }, GetUserById: { getUserById: profile }, GetQuotesByUser: { getQuotesByUser: quotes },
      ResolvePublicRoute: { resolvePublicRoute: { id: user.id, path: '/yazar/okur', chapterId: null } }, GetUserBadges: { getUserBadges: [] },
      GetUserScore: { getUserScore: { id: 'score', totalPoints: 1, dailyPoints: 0, weeklyPoints: 0, monthlyPoints: 0, stats: null } },
    }[request.postDataJSON().operationName];
    return route.fulfill({ headers, json: { data: data || {} } });
  });
});

/** The spaces between neighbours in every column, from the layout boxes (cards may be tilted). */
const columnGaps = (page, selector) => page.locator(selector).evaluate(grid => {
  const columns = new Map();
  for (const item of grid.children) columns.set(item.offsetLeft, [...(columns.get(item.offsetLeft) || []), item]);
  const gaps = [...columns.values()].flatMap(items => items.sort((a, b) => a.offsetTop - b.offsetTop).slice(1).map((item, index) => item.offsetTop - items[index].offsetTop - items[index].offsetHeight));
  return { columns: columns.size, gaps };
});

for (const [name, path, selector] of [
  ['quotes page', '/quotes', '.quotes-list'], ['profile quotes', '/yazar/okur?tab=quotes', '.quotes-tab-grid'], ['rooms', '/odalar', '.sessions-grid'],
]) {
  test(`${name}: cards follow each other without a gap from the taller neighbour`, async ({ page, isMobile }) => {
    await page.goto(path);
    if (name === 'profile quotes') await page.getByRole('tab', { name: /Alıntılar/ }).click();
    await expect(page.locator(`${selector} > *`).first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    if (!isMobile) await expect.poll(async () => (await columnGaps(page, selector)).columns).toBe(2);
    await expect.poll(async () => {
      const { gaps } = await columnGaps(page, selector);
      return Math.max(...gaps) <= 34 && Math.min(...gaps) >= 12;
    }).toBe(true);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name.replace(' ', '-')}-${isMobile ? 'mobile' : 'desktop'}.png`, fullPage: true });
  });
}

test('rooms: opening the note of a locked room and a narrower window raise no layout error', async ({ page, isMobile }) => {
  await page.addInitScript(() => { window.pageErrors = []; window.addEventListener('error', event => { if (event.message) window.pageErrors.push(event.message); }); });
  await page.goto('/odalar');
  await page.getByText('Oda 2', { exact: true }).click();
  await expect(page.getByText(/takipçilerine açık/)).toBeVisible();
  if (!isMobile) {
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(async () => (await columnGaps(page, '.sessions-grid')).columns).toBe(1);
  }
  expect(await page.evaluate(() => window.pageErrors)).toEqual([]);
});

test('the logo returns to the top of the home page', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.footer')).toBeAttached();
  await page.evaluate(() => window.scrollTo(0, 1500));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(500);
  await page.locator('.nav-logo').click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});
