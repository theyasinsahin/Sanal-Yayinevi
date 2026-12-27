const { test, expect } = require('@playwright/test');
const { at, dossier, estimate, fits, later, mockServer, page: list, partner, specs, terms, typed } = require('./publishing-fixtures.cjs');

const editor = typed('User', { id: 'editor', username: 'cinar', fullName: 'Çınar Editör', email: 'editor@example.test', role: 'PUBLISHER', profilePicture: '' });
const house = typed('ManagedPublisher', { ...partner, isPartner: true, isActive: true, setupNeeded: [], members: [typed('PublisherMember', { username: 'cinar', fullName: 'Çınar Editör' })],
  priceTable: typed('PriceTable', { version: 3, updatedAt: at, validUntil: later, expired: false, rows: [typed('PriceRow', { size: 'CM_13_5X21', pagesMin: 100, pagesMax: 300, paper: 'HAMUR_1', cover: 'KARTON', innerColor: 'BLACK', tiers: [500, 1000].map(quantity => typed('PriceTier', { quantity, unitMinor: 9050, totalMinor: quantity * 9050 })) })] }) });

test('a publisher finds a finished book, sends an offer and reads a request', async ({ page }, testInfo) => {
  let offer = null;
  const found = () => typed('DiscoveryBook', { id: 'b1', title: 'Deniz Feneri', urlSlug: 'deniz-feneri', imageUrl: '', summary: 'Bir roman.', authorName: 'Test Yazar', genres: ['Roman'], publishedAt: at, interestCount: 240, readerCount: 80, completionRate: 62, refreshedAt: at, hasManuscriptReview: false, openOfferId: offer && 'o1', acceptsOffers: true });
  const calls = await mockServer(page, editor, {
    PublisherPortalFeatures: () => ({ appFeatures: typed('AppFeatures', { publisherOffers: true }) }), MyPublisher: () => ({ myPublisher: house }), GetAllGenres: () => ({ getAllGenres: [] }),
    PublisherDiscovery: () => ({ publisherDiscovery: list('DiscoveryPage', [found()]) }),
    SendPublisherOffer: values => { offer = typed('SentOffer', { id: 'o1', status: 'SENT', open: true, dealType: values.dealType, validUntil: later, createdAt: at, bookTitle: 'Deniz Feneri' }); return { sendPublisherOffer: offer }; },
    SentPublisherOffer: () => ({ sentPublisherOffer: { ...offer, terms, contact: null, deal: null, statusHistory: [] } }),
    SentPublisherOffers: () => ({ sentPublisherOffers: list('SentOfferPage', [offer]) }),
    PublisherRequests: () => ({ publisherRequests: list('PublisherRequestPage', [typed('PublisherRequest', { id: 'r1', status: 'SENT', open: true, createdAt: at, respondBy: later, bookTitle: 'Deniz Feneri' })]) }),
    OpenPublisherRequest: () => ({ openPublisherRequest: typed('PublisherRequest', { id: 'r1', status: 'VIEWED', open: true, createdAt: at, respondBy: later, bookTitle: 'Deniz Feneri', specs, estimate: { ...estimate, deals: [] }, dossier, contact: null, deal: null, statusHistory: [] }) }),
    OfferMessages: () => ({ offerMessages: list('OfferMessagePage', []) }),
  });
  await page.goto('/publisher');
  const book = page.getByRole('article').filter({ hasText: 'Deniz Feneri' });
  await expect(book).toContainText('240');
  await fits(page); await page.screenshot({ path: testInfo.outputPath('kesif.png'), fullPage: true });
  await book.getByRole('button', { name: 'Teklif gönder' }).click();
  await book.getByLabel(/Telif oranı/).fill('12,5');
  await fits(page); await page.screenshot({ path: testInfo.outputPath('teklif-formu.png'), fullPage: true });
  await book.getByRole('button', { name: 'Teklifi gönder' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'teklif gönderildi' })).toBeVisible();
  expect(calls.find(call => call.operationName === 'SendPublisherOffer').variables).toMatchObject({ bookId: 'b1', terms: { royaltyPercent: 12.5 } });
  await book.getByRole('button', { name: 'Açık teklifinizi görün' }).click();
  await expect(page.getByRole('region', { name: 'Gönderilen teklif' })).toContainText('Yazar kabul edince mesajlaşma burada açılır.');

  await page.getByRole('button', { name: 'Gelen talepler' }).click();
  await page.getByRole('button', { name: 'Deniz Feneri talebini aç' }).click();
  await expect(page.getByRole('region', { name: 'Yazar dosyası' })).toContainText('satış değildir');
  await fits(page); await page.screenshot({ path: testInfo.outputPath('talep.png'), fullPage: true });
  await page.getByRole('button', { name: 'Fiyat tablosu', exact: true }).click();
  await expect(page.getByLabel(/Adet başı fiyat/).first()).toHaveValue('90,50');
  await fits(page); await page.screenshot({ path: testInfo.outputPath('fiyatlar.png'), fullPage: true });
});

test('accepting an offer opens a talk and says that nothing is signed', async ({ page }, testInfo) => {
  const author = typed('User', { id: 'writer', username: 'yazar', fullName: 'Test Yazar', email: 'writer@example.test', role: 'USER', profilePicture: '' });
  const nothing = Object.fromEntries('isbn printedAuthor publisher publicationYear publicationStatus purchaseUrl originalTitle translator preparedBy editionNumber coverDesigner pageDesigner printingPlace publicationEvidenceUrl reviewNote canEditContent submittedBy myClaim myEditRequest publishDate format targetAudience stats'.split(' ').map(name => [name, null]));
  const book = typed('Book', { ...nothing, id: 'b1', publicPath: '/kitap/deniz-feneri', kind: 'DIGITAL', title: 'Deniz Feneri', description: '', imageUrl: '', genres: [], classificationTags: [], narrativeFeatures: [], contentWarnings: [], classificationStatus: 'COMPLETE', pageCount: 1, authorId: author.id, author, commentCount: 0, likedBy: [], comments: [], tags: [], status: 'COMPLETED', digitalStatus: 'PUBLISHED', writingStatus: 'COMPLETED', chapters: [] });
  let status = 'VIEWED';
  const calls = await mockServer(page, author, {
    GetBookById: () => ({ getBookById: book }),
    OpenPublisherOffer: () => ({ openPublisherOffer: typed('PublisherOffer', { id: 'o1', status, open: true, dealType: 'TRADITIONAL', validUntil: later, createdAt: at, bookId: 'b1', bookTitle: 'Deniz Feneri', publisher: partner, terms, contact: null, deal: null, statusHistory: [] }) }),
    RespondToOffer: () => { status = 'ACCEPTED_FOR_TALKS'; return { respondToOffer: typed('PublisherOffer', { id: 'o1', status, open: true }) }; },
    OfferMessages: () => ({ offerMessages: list('OfferMessagePage', []) }),
  });
  await page.goto('/dashboard/b1?panel=publishing&teklif=o1');
  const offer = page.getByRole('region', { name: 'Yayınevi teklifi' });
  await offer.getByRole('button', { name: 'Görüşmeyi kabul et' }).click();
  await expect(offer).toContainText('Kabul etmek sözleşme imzalamak değildir.');
  await fits(page); await page.screenshot({ path: testInfo.outputPath('kabul.png'), fullPage: true });
  await offer.getByRole('form').getByRole('button', { name: 'Görüşmeyi kabul et' }).click();
  await expect(offer.getByLabel('Mesajın')).toBeVisible();
  expect(calls.find(call => call.operationName === 'RespondToOffer').variables).toEqual({ id: 'o1', accept: true, message: null, email: null, phone: null });
});
