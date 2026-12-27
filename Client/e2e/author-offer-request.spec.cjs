const { test, expect } = require('@playwright/test');
const { at, dossier, estimate, fits, later, mockServer, page: list, partner, specs, typed } = require('./publishing-fixtures.cjs');

const user = typed('User', { id: 'writer', username: 'yazar', fullName: 'Test Yazar', email: 'writer@example.test', role: 'USER', profilePicture: '', entitlements: ['AUTHOR_PUBLISHER_REQUESTS'] });
const empty = names => Object.fromEntries(names.split(' ').map(name => [name, null]));
const book = typed('Book', { ...empty('isbn printedAuthor publisher publicationYear publicationStatus purchaseUrl originalTitle translator preparedBy editionNumber coverDesigner pageDesigner printingPlace publicationEvidenceUrl reviewNote canEditContent submittedBy myClaim myEditRequest publishDate format targetAudience stats'),
  id: 'b1', publicPath: '/kitap/deniz-feneri', kind: 'DIGITAL', title: 'Deniz Feneri', description: 'Bir roman', imageUrl: '', genres: [], classificationTags: [], narrativeFeatures: [], contentWarnings: [], classificationStatus: 'COMPLETE',
  pageCount: 1, authorId: user.id, author: user, commentCount: 0, likedBy: [], comments: [], tags: [], status: 'COMPLETED', digitalStatus: 'PUBLISHED', writingStatus: 'COMPLETED', chapters: [] });

test('an author calculates the cost of a print, asks a publisher and shares contact details', async ({ page }, testInfo) => {
  let request = null, contact = null;
  const messages = [typed('OfferMessage', { id: 'm1', side: 'PUBLISHER', mine: false, text: 'Dosyanı okuduk, görüşmek isteriz.', createdAt: at })];
  const calls = await mockServer(page, user, {
    GetBookById: () => ({ getBookById: book }),
    MyEntitlements: () => ({ me: typed('User', { id: user.id, entitlements: user.entitlements }) }),
    AuthorPublishing: () => ({ authorPublishing: typed('AuthorPublishing', { interestCount: 240, wordCount: 60000, blockers: [], sampleLimit: 3, suggestedPages: [typed('SuggestedPages', { size: 'CM_13_5X21', pages: 224 })],
      chapters: ['Fırtına', 'Liman', 'Mektup', 'Sis'].map((title, index) => typed('SampleChapterChoice', { id: `c${index + 1}`, title })), consent: typed('LegalDocument', { version: 'taslak-1', title: 'Kitap dosyasının yayınevine aktarılması', body: 'TODO(KVKK): onay metni.' }),
      publishers: [{ ...partner, thresholdReached: true, openRequestId: request && 'r1', pricesValidUntil: later, pricesExpired: false, options: [typed('PrintOption', { size: 'CM_13_5X21', pagesMin: 100, pagesMax: 300, paper: 'HAMUR_1', cover: 'KARTON', innerColor: 'BLACK', quantities: [500, 1000] })] }] }) }),
    MyPublisherOffers: () => ({ myPublisherOffers: list('PublisherOfferPage', []) }),
    MyOfferRequests: () => ({ myOfferRequests: list('OfferRequestPage', request ? [request] : []) }),
    EstimatePrint: () => ({ estimatePrint: estimate }),
    SendOfferRequest: () => { request = typed('OfferRequest', { id: 'r1', status: 'REPLIED', open: true, createdAt: at, respondBy: null, bookId: 'b1', bookTitle: book.title, publisher: typed('PartnerPublisher', { id: 'p1', name: partner.name }) }); return { sendOfferRequest: request }; },
    MyOfferRequest: () => ({ myOfferRequest: { ...request, status: contact ? 'CONTACT_SHARED' : 'REPLIED', updatedAt: at, consentAt: at, specs, estimate, dossier, contact, deal: null, statusHistory: [] } }),
    OfferMessages: () => ({ offerMessages: list('OfferMessagePage', messages) }),
    ShareOfferContact: ({ email, phone }) => { contact = typed('OfferContact', { email: email || '', phone: phone || '', at }); return { shareOfferContact: contact }; },
  });
  await page.goto('/dashboard/b1?panel=publishing');
  const panel = page.getByRole('region', { name: 'Yayınevi', exact: true });
  await expect(panel).toContainText('Teklif almak ve yanıtlamak ücretsizdir');
  await panel.getByRole('button', { name: 'Baskı hesabı yap' }).click();
  await panel.getByLabel('Adet').selectOption('1000');
  await panel.getByRole('button', { name: 'Tahmini tutarı hesapla' }).click();
  await expect(panel).toContainText('tahmini, bağlayıcı değil'); await expect(panel).toContainText('1 Aralık 2026 tarihli');
  await fits(page); await page.screenshot({ path: testInfo.outputPath('hesap.png'), fullPage: true });
  await panel.getByRole('checkbox', { name: 'Fırtına' }).check();
  await panel.getByRole('checkbox', { name: /yalnızca Çınar Yayınları ile paylaşılmasına/ }).check();
  await panel.getByRole('button', { name: 'Talebi gönder' }).click();
  await panel.getByRole('button', { name: 'Çınar Yayınları talebini aç' }).click();
  expect(calls.find(call => call.operationName === 'SendOfferRequest').variables.input).toMatchObject({ publisherId: 'p1', sampleChapterIds: ['c1'], priceTableVersion: 3, consent: { publisherId: 'p1', version: 'taslak-1' } });

  const detail = page.getByRole('region', { name: 'Teklif talebi' });
  await expect(detail).toContainText('Dosyanı okuduk');
  await detail.getByRole('button', { name: 'İletişim bilgimi paylaş' }).click();
  await detail.getByLabel('Telefon').fill('0555 111 22 33');
  await fits(page); await page.screenshot({ path: testInfo.outputPath('talep.png'), fullPage: true });
  await detail.getByRole('button', { name: 'Paylaş', exact: true }).click();
  await expect(detail).toContainText('Paylaştığın iletişim bilgisi: writer@example.test · 0555 111 22 33');
  await detail.getByRole('button', { name: '← Bütün talepler' }).click();
  await expect(page.getByRole('region', { name: 'Taleplerin' })).toBeVisible();
});

test('the checklist before signing says that it is a draft and no legal advice', async ({ page }, testInfo) => {
  await mockServer(page, user, {});
  await page.goto('/imza-oncesi');
  await expect(page.getByRole('heading', { name: 'İmzadan önce' })).toBeVisible();
  await expect(page.locator('.community-page')).toContainText('hukuki tavsiye değildir');
  for (const title of ['Yazılı sözleşme', 'Telif oranı', 'Süre', 'Baskı adedi', 'E-kitap hakkı', 'Hakların geri dönüşü']) await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await fits(page); await page.screenshot({ path: testInfo.outputPath('imza-oncesi.png'), fullPage: true });
});
