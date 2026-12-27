const { expect } = require('@playwright/test');

// Fixed answers for the publisher screens: a small in-memory stand-in for the server, no real backend.
const at = '2026-12-24T09:00:00.000Z', later = '2027-06-01T20:59:59.000Z';
const typed = (__typename, values) => ({ ...values, __typename });
const page = (name, items) => typed(name, { items, total: items.length, page: 1, totalPages: 1 });
const template = typed('DealTemplate', { id: 't1', type: 'TRADITIONAL', typeLabel: 'Yayınevi masrafı üstlenir', title: 'Klasik yayın', summary: 'Baskı, dağıtım ve tanıtım bizden.', royaltyPercent: 10, authorCostPercent: 0 });
const partner = typed('PartnerPublisher', { id: 'p1', name: 'Çınar Yayınları', shortName: 'Çınar', logoUrl: '', intro: 'Roman ve öykü yayımlar.', interestThreshold: 200, responseDays: 14, genres: [typed('Genre', { id: 'g1', name: 'Roman' })], dealTemplates: [template] });
const choice = ([code, label]) => typed('PrintChoice', { code, label });
const printChoices = typed('PrintChoices', { pagesMin: 16, pagesMax: 2000, sizes: [['CM_13_5X21', '13,5 × 21 cm']].map(choice), papers: [['HAMUR_1', '1. hamur'], ['ENZO', 'Enzo']].map(choice), covers: [['KARTON', 'Karton kapak']].map(choice), innerColors: [['BLACK', 'Siyah beyaz']].map(choice) });
const estimate = typed('PrintEstimate', { priceTableVersion: 3, priceTableDate: '2026-12-01T09:00:00.000Z', validUntil: later, unitMinor: 9050, totalMinor: 9050000, deals: [typed('DealCost', { authorCostMinor: 0, template })] });
const specs = typed('PrintSpecs', { size: 'CM_13_5X21', pages: 224, paper: 'HAMUR_1', cover: 'KARTON', innerColor: 'BLACK', quantity: 1000 });
const dossier = typed('OfferDossier', { title: 'Deniz Feneri', authorName: 'Test Yazar', summary: 'Bir fener bekçisinin romanı.', genres: ['Roman'], wordCount: 60000, chapterCount: 12, readerCount: 80, completionRate: 62, interestCount: 240, takenAt: at, sampleChapters: [typed('SampleChapter', { title: 'Fırtına', text: 'Gece boyunca rüzgâr dinmedi.' })] });
const terms = typed('OfferTerms', { royaltyPercent: 12.5, advance: true, printRun: 1500, rightsYears: 3, ebookRights: false, notes: 'Kapağı birlikte seçeriz.' });

/** Signs `user` in and answers every request from `answers` (operation name → data). */
async function mockServer(browserPage, user, answers) {
  const calls = [];
  await browserPage.addInitScript(person => {
    localStorage.setItem('token', `fixture.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }))}.fixture`);
    localStorage.setItem('user', JSON.stringify(person)); localStorage.setItem('userId', person.id);
  }, user);
  await browserPage.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.hostname === '127.0.0.1' && url.port === '3100') return route.continue();
    if (url.hostname !== '127.0.0.1' || url.port !== '5001') return route.abort();
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const { operationName, variables } = request.postDataJSON();
    calls.push({ operationName, variables });
    const common = { Me: { me: user }, GetUnreadNotificationCount: { getUnreadNotificationCount: 0 }, GetUnreadMessageCount: { getUnreadMessageCount: 0 }, PrintChoices: { printChoices }, GetCommunityConfig: { getCommunityConfig: typed('CommunityConfig', { email: '', phone: '', socials: null }) } };
    return route.fulfill({ headers, json: { data: answers[operationName]?.(variables) || common[operationName] || {} } });
  });
  return calls;
}
const fits = async browserPage => expect(await browserPage.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

/** The fixed header must not cover the title of the page. */
const clearOfHeader = async browserPage => {
  await browserPage.evaluate(() => window.scrollTo(0, 0));
  const [header, title] = await Promise.all([browserPage.locator('.navigation-bar').first().boundingBox(), browserPage.locator('.page-masthead__inner').first().boundingBox()]);
  expect(title.y).toBeGreaterThanOrEqual(header.y + header.height);
};

module.exports = { clearOfHeader, at, later, typed, page, template, partner, printChoices, estimate, specs, dossier, terms, mockServer, fits };
