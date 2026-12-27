const { test, expect } = require('@playwright/test');

const user = { id: 'reader', username: 'okur', fullName: 'Test Okur', email: 'reader@example.test', role: 'USER' };
const RIGHTS = ['READER_QUOTE_NOTEBOOK', 'READER_WEEKLY_REPORT'];
const plan = (code, name, monthlyMinor, yearlyMinor, studentMonthlyMinor = null) => ({ __typename: 'Package', code, name, monthlyMinor, yearlyMinor, studentMonthlyMinor, trialDays: 7, entitlements: RIGHTS, onSale: true });
const plans = [plan('READER', 'Okur', 4900, 44900, 2900), plan('AUTHOR', 'Yazar', 11900, 109900), plan('HOST', 'Ev Sahibi', 9900, 89900), plan('BUNDLE', 'Betik Yerlisi', 17900, 164900)];
const documents = [['PRE_INFORMATION', 'Ön bilgilendirme'], ['WITHDRAWAL_WAIVER', 'Cayma hakkı istisnası']].map(([type, title]) => ({ __typename: 'LegalDocument', type, version: 'taslak-1', title, body: 'Metin hazırlanıyor.' }));
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };

/** The server with the fake payment provider: the package exists only after the payment page has been passed. */
async function mockServer(page) {
  const state = { subscription: null, birthDateNeeded: true, started: null, unexpected: [] };
  await page.addInitScript(user => {
    localStorage.setItem('token', `fixture.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }))}.fixture`);
    localStorage.setItem('user', JSON.stringify(user)); localStorage.setItem('userId', user.id);
  }, user);
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin === 'http://127.0.0.1:3100') return route.continue();
    if (url.hostname !== '127.0.0.1' || url.port !== '5001') return route.abort();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (url.pathname === '/fake-pay') {
      return route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<h1>Sahte ödeme sayfası</h1><a href="/fake-pay/done">Ödemeyi onayla</a>' });
    }
    if (url.pathname === '/fake-pay/done') {
      state.subscription = { __typename: 'PackageSubscription', id: 'sub-1', plan: state.started.plan, period: state.started.period, variant: 'STANDARD', priceMinor: 4900, status: 'TRIALING', open: true,
        currentPeriodEnd: '2027-01-10T09:00:00.000Z', trialEndsAt: '2027-01-10T09:00:00.000Z', creditDays: 0, renewsAt: '2027-01-10T09:00:00.000Z', accessEndsAt: '2027-01-13T09:00:00.000Z', canRetryPayment: false, renewalMinor: 4900, studentUntil: null, events: [] };
      return route.fulfill({ contentType: 'text/html', body: '<script>location.replace("http://127.0.0.1:3100/abonelik/sonuc?durum=basarili&paket=READER")</script>' });
    }
    const { query, operationName, variables = {} } = request.postDataJSON();
    const operation = operationName || query.match(/(?:mutation|query)\s+(\w+)/)?.[1];
    const me = { __typename: 'User', ...user, birthDateNeeded: state.birthDateNeeded };
    const respond = {
      Me: () => ({ me }),
      Packages: () => ({ appFeatures: { __typename: 'AppFeatures', packagePreview: false }, plans }),
      MyPackageState: () => ({ availableTrials: state.subscription ? [] : ['READER', 'AUTHOR', 'HOST', 'BUNDLE'], mySubscriptions: state.subscription ? [state.subscription] : [] }),
      CheckoutDetails: () => ({ plans, purchaseDocuments: documents, availableTrials: ['READER'], myStudentStatus: { __typename: 'StudentStatus', verified: false, expiresAt: null }, me }),
      UpdateBirthDate: () => { state.birthDateNeeded = false; return { updateBirthDate: { __typename: 'User', id: user.id, birthDate: variables.birthDate, birthDateNeeded: false, canCorrectBirthDate: true } }; },
      StartSubscription: () => { state.started = variables; return { startSubscription: { __typename: 'Checkout', url: 'http://127.0.0.1:5001/fake-pay' } }; },
    }[operation];
    if (!respond) state.unexpected.push(operation);
    return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(respond ? { data: respond() } : { data: null, errors: [{ message: `Beklenmeyen işlem: ${operation}` }] }) });
  });
  return state;
}

test('a reader starts the trial through the payment page and sees the open package', async ({ page }) => {
  const state = await mockServer(page);
  await page.goto('/paketler');
  const card = page.getByRole('article', { name: 'Okur paketi' });
  await expect(card).toContainText('49,00');
  await page.getByRole('radio', { name: 'Yıllık' }).check();
  await expect(card).toContainText('449,00');
  await page.getByRole('radio', { name: 'Aylık' }).check();
  // The buttons of packages that stand side by side share one line, also beside the card with the student price.
  const buttons = await page.locator('.package-card').evaluateAll(cards => cards.map(item => ({ top: Math.round(item.getBoundingClientRect().top), button: item.querySelector('.package-card__actions .btn')?.getBoundingClientRect().bottom })));
  for (const one of buttons) for (const other of buttons) if (one.button && other.button && one.top === other.top) expect(Math.abs(one.button - other.button)).toBeLessThan(1);
  await card.getByRole('link', { name: '7 gün ücretsiz dene' }).click();

  await expect(page).toHaveURL(/\/paketler\/odeme\?paket=READER&donem=aylik$/);
  await page.getByLabel(/^Doğum tarihin/).fill('1995-03-07');
  await page.getByLabel(/^Ad soyad/).fill('Test Okur');
  await page.getByLabel(/^Adres/).fill('Örnek Mahallesi, Deneme Sokak 1, İstanbul');
  const pay = page.getByRole('button', { name: 'Güvenli ödemeye geç' });
  for (const { title } of documents) await page.getByRole('checkbox', { name: new RegExp(title) }).check();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await pay.click();

  await expect(page.getByRole('heading', { name: 'Sahte ödeme sayfası' })).toBeVisible();
  expect(state.started).toMatchObject({ plan: 'READER', period: 'MONTHLY', variant: 'STANDARD', consents: documents.map(({ type, version }) => ({ type, version })) });
  expect(JSON.stringify(state.started)).not.toMatch(/price|amount|card/i);
  await page.getByRole('link', { name: 'Ödemeyi onayla' }).click();

  await expect(page.getByRole('heading', { name: 'Okur paketin açıldı' })).toBeVisible();
  await page.goto('/paketler');
  await expect(card.getByRole('link', { name: 'Paketin açık, yönet' })).toBeVisible();
});

test('the result page never claims a package the server does not have', async ({ page }) => {
  await mockServer(page);
  await page.goto('/abonelik/sonuc?durum=basarili&paket=READER');
  await expect(page.getByRole('heading', { name: 'Ödemen kontrol ediliyor' })).toBeVisible();
  await page.goto('/abonelik/sonuc?durum=basarisiz&paket=READER');
  await expect(page.getByRole('heading', { name: 'Ödeme tamamlanmadı' })).toBeVisible();
});
