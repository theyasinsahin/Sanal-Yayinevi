const { test, expect } = require('@playwright/test');

const book = (id, title) => ({
  __typename: 'Book', id, publicPath: `/kitap/${id}`, title, description: 'Okurlarla buluşan bir eser.', imageUrl: '', pageCount: 30,
  publishDate: '2026-11-01T12:00:00.000Z', status: 'COMPLETED', kind: 'DIGITAL', printedAuthor: '', publisher: '', publicationYear: null, isbn: null,
  author: { __typename: 'User', id: `author-${id}`, username: 'ipek', fullName: 'İpek Yazar', profilePicture: '' },
  format: null, genres: [], classificationTags: [], narrativeFeatures: [], targetAudience: null, contentWarnings: [], classificationStatus: 'NEEDS_REVIEW',
  stats: { __typename: 'BookStats', likes: 2, views: 20 }, commentCount: 0,
});
const popular = book('popular', 'Çok Okunan Roman');
const fresh = book('fresh', 'Yeni Roman');

async function mockCatalog(page) {
  const calls = [], unexpected = [];
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.hostname === '127.0.0.1' && url.port === '3100') return route.continue();
    if (url.hostname === '127.0.0.1' && url.port === '5001') {
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      const operation = request.postDataJSON()?.operationName;
      if (operation === 'GetBookFeed') {
        const variables = request.postDataJSON().variables; calls.push(variables);
        const books = variables.sort === 'POPULAR' ? [popular, fresh] : [fresh, popular];
        return route.fulfill({ headers, json: { data: { getBookFeed: { __typename: 'BookFeedPage', books: variables.search ? [] : books, hasNextPage: false, endCursor: null } } } });
      }
      const responses = {
        GetClassificationOptions: { getClassificationOptions: { formats: [], genres: [], narrativeFeatures: [], targetAudiences: [], contentWarnings: [] } },
        GetAllGenres: { getAllGenres: [] },
        GetCommunityConfig: { getCommunityConfig: { email: '', phone: '', socials: {} } }, FooterFeatures: { appFeatures: { __typename: 'AppFeatures', subscriptions: false, packagePreview: false, roadmap: false } },
      };
      if (!responses[operation]) unexpected.push(operation);
      return route.fulfill({ headers, json: { data: responses[operation] || {} } });
    }
    return route.abort();
  });
  return { calls, unexpected };
}

// Telefonda filtreler kapalı açılır; seçeneklere ulaşmak için bölümü aç.
async function openFilters(page) {
  const summary = page.locator('.feed-filters-disclosure > summary');
  if (await summary.isVisible()) await summary.click();
}

test('the catalogue sorts and searches, and neither cards nor filters mention money', async ({ page }, testInfo) => {
  const app = await mockCatalog(page);
  await page.goto('/feed');
  await expect(page.locator('.book-card .book-title')).toHaveText(['Yeni Roman', 'Çok Okunan Roman']);
  await openFilters(page);
  await page.getByRole('radio', { name: 'En Popüler', exact: true }).check();
  await expect.poll(() => app.calls.at(-1).sort).toBe('POPULAR');
  await expect(page.locator('.book-card .book-title')).toHaveText(['Çok Okunan Roman', 'Yeni Roman']);
  await expect(page.locator('main').getByText(/\bTL\b|₺|destek|kampanya/i)).toHaveCount(0);
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('discovery.png'), fullPage: true });
  await page.getByRole('searchbox', { name: 'Kitap, yazar veya alıntı ara', exact: true }).fill('Bulunmayan');
  await expect(page.getByText('Aramanızla eşleşen kitap bulunamadı.')).toBeVisible();
  expect(app.calls.at(-1)).toMatchObject({ sort: 'POPULAR', search: 'Bulunmayan' });
  expect(app.unexpected).toEqual([]);
});
