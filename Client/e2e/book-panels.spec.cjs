const { test, expect } = require('@playwright/test');

const user = { __typename: 'User', id: 'writer', username: 'yazar', fullName: 'Test Yazar', email: 'writer@example.test', role: 'USER', profilePicture: '' };
const at = '2026-12-24T09:00:00.000Z';
const empty = names => Object.fromEntries(names.split(' ').map(name => [name, null]));
const book = { ...empty('isbn printedAuthor publisher publicationYear publicationStatus purchaseUrl originalTitle translator preparedBy editionNumber coverDesigner pageDesigner printingPlace publicationEvidenceUrl reviewNote canEditContent submittedBy myClaim myEditRequest publishDate format targetAudience stats'),
  __typename: 'Book', id: 'b1', publicPath: '/kitap/deniz-feneri', kind: 'DIGITAL', title: 'Deniz Feneri', description: 'Bir roman', imageUrl: '', genres: [], classificationTags: [], narrativeFeatures: [], contentWarnings: [], classificationStatus: 'COMPLETE',
  pageCount: 1, authorId: user.id, author: user, commentCount: 0, likedBy: [], comments: [], tags: [], status: 'WRITING', digitalStatus: 'PUBLISHED', writingStatus: 'WRITING',
  chapters: [{ __typename: 'Chapter', id: 'ch1', title: 'Fırtına', content: '<p>Gece boyunca rüzgâr dinmedi.</p>', music: null, isHidden: false, canReadContent: true, accessStatus: 'READABLE', wordCount: 4, publishAt: null, scheduleState: null, createdAt: at, pageCount: 1 }] };

const hidden = empty('readers estimatedReaders completedReaders lossRate averageSeconds medianSeconds secondsPerWord skimmed activity summary');
const summary = { __typename: 'ReaderCommentSummary', themes: ['Fırtına sahnesi', 'Fener bekçisinin geçmişi'], praise: ['Deniz betimlemeleri canlı bulunmuş.'], criticism: ['Bir okur orta bölümü yavaş bulmuş.'],
  confusionPoints: [{ __typename: 'ReaderConfusion', paragraphIndex: 6, note: 'Kapıyı kimin açtığı anlaşılmamış.' }], sentiment: { __typename: 'ReaderSentiment', positive: 0.7, mixed: 0.2, negative: 0.1 },
  representativeQuotes: ['Rüzgârı içimde duydum.'], commentCount: 48, readCount: 48, generatedAt: at };
const paragraphs = [[2, 1, 0], [6, 9, 3], [7, 4, 5], [15, 2, 1], [22, 1, 1], [30, 0, 2]].map(([paragraphIndex, comments, quotes]) => ({ __typename: 'ParagraphActivity', paragraphIndex, comments, quotes, excerpt: 'Fenerin ışığı bir an söndü, sonra kapı ağır ağır açıldı.' }));
const readers = [420, 388, 301, 296, 240, 4, 212];
const insights = { __typename: 'BookReaderInsights', minReaders: 5, readers: 431, summariesEnabled: true, generatedAt: at, summary, chapters: readers.map((count, index) => ({ __typename: 'ChapterReaderInsight', chapterId: `ch${index + 1}`, order: index + 1,
  title: ['Fırtına', 'Fenerin Bekçisi ve Unutulmuş Mektupların Uzun Hikâyesi', 'Liman', 'Mektup', 'Sis', 'Gece Nöbeti', 'Dönüş'][index], wordCount: 2400, ...hidden, enoughData: count > 4,
  ...(count > 4 && { readers: count, estimatedReaders: index ? null : 35, completedReaders: count - 20, lossRate: index && index !== 6 ? 1 - count / readers[index - 1] : null, averageSeconds: 700, medianSeconds: index === 3 ? 95 : 610, secondsPerWord: 0.25, skimmed: index === 3,
    activity: { __typename: 'ChapterActivity', paragraphCount: 34, commentCount: 19, quoteCount: 12, unplacedCount: 2, paragraphs }, summary: index ? null : summary }) })) };

async function mockApi(page, answers) {
  await page.addInitScript(user => {
    localStorage.setItem('token', `fixture.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }))}.fixture`);
    localStorage.setItem('user', JSON.stringify(user)); localStorage.setItem('userId', user.id);
  }, user);
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.hostname === '127.0.0.1' && url.port === '3100') return route.continue();
    if (url.hostname !== '127.0.0.1' || url.port !== '5001') return route.abort();
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (url.pathname.startsWith('/api/exports/')) return route.fulfill({ headers, contentType: 'application/pdf', body: '%PDF-1.7' });
    const { operationName, variables } = request.postDataJSON();
    const common = { GetBookById: { getBookById: book }, Me: { me: user }, ChapterWarningSuggestions: { chapterWarningSuggestions: [] }, GetUnreadNotificationCount: { getUnreadNotificationCount: 0 }, GetUnreadMessageCount: { getUnreadMessageCount: 0 } };
    return route.fulfill({ headers, json: { data: answers[operationName]?.(variables) || common[operationName] || {} } });
  });
}
/** On phones the chapters are in a drawer. */
const openChapter = async (page, title) => {
  const drawer = page.getByRole('button', { name: /^Bölümler \(/ });
  if (await drawer.isVisible()) await drawer.click();
  await page.locator('#dashboard-chapter-sidebar').getByText(title).click();
};
const fits = async page => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

test('an author reads the reader insights next to the editor', async ({ page }, testInfo) => {
  await mockApi(page, { BookReaderInsights: () => ({ bookReaderInsights: insights }) });
  await page.goto('/dashboard/b1');
  await page.getByRole('button', { name: 'Okur Analizi' }).click();
  const panel = page.getByRole('region', { name: 'Okur Analizi', exact: true });
  await expect(panel.getByRole('row', { name: /Gece Nöbeti/ })).toContainText('Yeterli veri yok');
  await expect(panel).toContainText('Rüzgârı içimde duydum.');
  await fits(page);
  await page.screenshot({ path: testInfo.outputPath('okur-analizi.png') });
  await panel.getByRole('heading', { name: 'Bölüm ayrıntısı' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('okur-analizi-ayrinti.png') });
  await page.getByRole('button', { name: 'Yazı', exact: true }).click();
  await expect(page.locator('.ql-editor')).toContainText('Gece boyunca rüzgâr dinmedi.');
});

test('an author asks for a pre-assessment, reads it and shares it', async ({ page }, testInfo) => {
  const metrics = { __typename: 'ManuscriptMetrics', words: 52000, chapters: 12, estimatedPages: 208, averageSentenceWords: 11.4, readability: 72, dialogueRatio: 0.31, lexicalDiversity: 0.64 };
  const report = { __typename: 'ManuscriptReport', summary: 'Issız bir adada yaşayan fener bekçisi, kıyıya vuran mektuplarla geçmişiyle yüzleşir.', strengths: ['Deniz betimlemeleri canlı.', 'Bekçinin sesi tutarlı.'], risks: ['Orta bölümlerde tempo düşüyor.'],
    consistencyIssues: [{ __typename: 'ManuscriptIssue', type: 'TIMELINE', chapterRefs: [2, 5], note: 'Fırtına önce kışın, sonra yazın geçiyor.' }],
    rubric: [['PLOT', 4], ['CHARACTER', 5], ['LANGUAGE', 4], ['ORIGINALITY', 3], ['MARKET', 3]].map(([key, score]) => ({ __typename: 'ManuscriptRubric', key, score, reason: 'Bölümler boyunca belirgin, ancak son üçte birde daha fazla gerilim gerekiyor.' })),
    comparableTitles: [{ __typename: 'ComparableTitle', bookId: 'p1', title: 'Deniz Feneri Günlükleri', author: 'Örnek Yazar', reason: 'Ortak tür: Roman' }], genreSuggestions: [{ __typename: 'Term', id: 'g1', name: 'Roman' }], audienceSuggestion: { __typename: 'Term', id: 'a1', name: 'Yetişkin' }, contentWarningSuggestions: [] };
  let consent = false, review = null;
  const consentState = () => ({ __typename: 'ManuscriptConsent', version: 'taslak-1', text: 'TODO(KVKK): onay metni.', accepted: consent, acceptedAt: consent ? at : null });
  await mockApi(page, {
    ManuscriptReview: () => ({ manuscriptReview: review }),
    ManuscriptReviewEstimate: () => ({ manuscriptReviewEstimate: { __typename: 'ManuscriptEstimate', enabled: true, source: 'CHAPTERS', estimatedUsd: 0.21, limitUsd: 0.5, withinLimit: true, alreadyReviewed: Boolean(review), metrics, consent: consentState() } }),
    SetManuscriptReviewConsent: ({ accept }) => { consent = accept; return { setManuscriptReviewConsent: consentState() }; },
    RequestManuscriptReview: () => {
      review = { __typename: 'ManuscriptReview', id: 'r1', bookId: 'b1', state: 'DONE', failure: null, canRetry: false, source: 'CHAPTERS', outdated: false, estimatedUsd: 0.21, costUsd: null, sharedWithPublishers: false, createdAt: at, finishedAt: at, metrics, report, myEditorScore: null };
      return { requestManuscriptReview: review };
    },
    SetManuscriptReviewSharing: ({ shared }) => { review = { ...review, sharedWithPublishers: shared }; return { setManuscriptReviewSharing: review }; },
  });
  await page.goto('/dashboard/b1?panel=review');
  const panel = page.getByRole('region', { name: 'Ön Değerlendirme', exact: true });
  await expect(panel.getByRole('button', { name: 'Ön değerlendirme iste' })).toBeDisabled();
  await page.screenshot({ path: testInfo.outputPath('on-degerlendirme-istek.png') });
  await panel.getByRole('checkbox').check();
  await panel.getByRole('button', { name: 'Ön değerlendirme iste' }).click();
  await expect(panel).toContainText('Fırtına önce kışın');
  await fits(page);
  await panel.getByRole('button', { name: 'Yayınevleriyle paylaş' }).click();
  await page.getByRole('button', { name: 'Paylaş', exact: true }).click();
  await expect(panel).toContainText('yayınevleriyle paylaşılıyor');
  await panel.getByRole('heading', { name: 'Rapor' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('on-degerlendirme-rapor.png') });
});

test('an author plans a hidden chapter and takes the book out as a file', async ({ page }, testInfo) => {
  const hiddenChapter = { ...book.chapters[0], id: 'ch2', title: 'Liman', isHidden: true };
  const file = { __typename: 'BookExport', id: 'e1', format: 'PDF', state: 'RUNNING', failure: null, includeHidden: false, sizeBytes: null, pages: null, omittedPictures: 0, missingCharacters: [], createdAt: at, expiresAt: at };
  let files = [], asked = 0;
  await mockApi(page, {
    GetBookById: () => ({ getBookById: { ...book, chapters: [book.chapters[0], hiddenChapter] } }),
    ScheduleChapter: ({ publishAt }) => { Object.assign(hiddenChapter, { publishAt, scheduleState: 'SCHEDULED' }); return { scheduleChapter: hiddenChapter }; },
    BookExports: () => { if (files.length && (asked += 1) > 1) files = [{ ...file, state: 'READY', sizeBytes: 410000, pages: 151 }]; return { bookExports: files }; },
    RequestBookExport: () => { files = [file]; return { requestBookExport: file }; },
  });
  await page.goto('/dashboard/b1');
  await expect(page.getByRole('button', { name: 'Dışa Aktar' })).toBeVisible();
  await openChapter(page, 'Liman');
  const plan = page.getByRole('region', { name: 'Zamanlı yayın' });
  await plan.getByRole('button', { name: 'Yayın zamanı seç' }).click();
  await page.screenshot({ path: testInfo.outputPath('yayin-zamani.png') });
  await page.getByRole('button', { name: 'Kaydet', exact: true }).last().click();
  await expect(plan).toContainText('kendiliğinden yayınlanacak');
  await fits(page);
  await page.screenshot({ path: testInfo.outputPath('planli-bolum.png') });
  await page.getByRole('button', { name: 'Dışa Aktar' }).click();
  const panel = page.getByRole('region', { name: 'Dışa Aktar', exact: true });
  await panel.getByRole('button', { name: 'PDF hazırla' }).click();
  await expect(panel).toContainText('151 sayfa');
  await fits(page);
  await page.screenshot({ path: testInfo.outputPath('disa-aktar.png') });
  const download = page.waitForEvent('download');
  await panel.getByRole('button', { name: 'İndir' }).click();
  expect((await download).suggestedFilename()).toBe('Deniz Feneri.pdf');
});

test('without the author package every closed feature names the package', async ({ page }, testInfo) => {
  const hiddenChapter = { ...book.chapters[0], isHidden: true };
  await mockApi(page, {
    MyEntitlements: () => ({ me: { __typename: 'User', id: user.id, entitlements: [] } }),
    GetBookById: () => ({ getBookById: { ...book, chapters: [hiddenChapter] } }),
    BookExports: () => ({ bookExports: [] }),
  });
  await page.goto('/dashboard/b1?panel=export');
  const card = page.getByRole('complementary', { name: 'Paket gerekiyor' });
  await expect(card).toContainText('Yazar ve Betik Yerlisi paketlerinde');
  await fits(page);
  await page.screenshot({ path: testInfo.outputPath('kilitli-disa-aktar.png') });
  await page.getByRole('button', { name: 'Yazı', exact: true }).click();
  await openChapter(page, 'Fırtına');
  await page.getByText('İleri bir tarihte yayınlamak ister misin?').click();
  await expect(card).toBeVisible();
  await fits(page);
  await page.screenshot({ path: testInfo.outputPath('kilitli-plan.png') });
});
