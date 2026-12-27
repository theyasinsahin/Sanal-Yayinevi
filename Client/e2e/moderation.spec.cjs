const { test, expect } = require('@playwright/test');

const user = { __typename: 'User', id: 'reader', username: 'okur', fullName: 'Test Okur', email: 'reader@example.test', role: 'ADMIN', profilePicture: '' };
const writer = { ...user, id: 'writer', username: 'yazar', fullName: 'Test Yazar', role: 'USER' };
const at = '2026-12-24T09:00:00.000Z';
const entry = { __typename: 'SessionEntry', id: 'entry-1', sessionId: 'room', content: 'Odadaki ilk yazı.', likedBy: [], likeCount: 0, underReview: false, createdAt: at, user: writer };
const session = { __typename: 'Session', purpose: 'ROOM', id: 'room', publicPath: '/oturum/kitap-sohbeti', title: 'Kitap sohbeti', description: 'Birlikte okuyalım.', coverImageUrl: '', type: 'OPEN', isActive: true, tags: [], participantCount: 1, viewerCanEnter: true, createdAt: at, updatedAt: at, createdBy: writer };
const person = { __typename: 'ModerationPerson', id: 'writer', username: 'yazar', fullName: 'Test Yazar' };
const moderationCase = { __typename: 'ModerationCase', id: 'k1', targetType: 'COMMENT', targetId: 'c1', targetState: 'HELD', place: {}, book: { __typename: 'ModerationBook', id: 'b1', title: 'Deniz Feneri' },
  author: person, source: 'USER_REPORT', categories: ['HARASSMENT', 'HATE'], priority: 2, state: 'OPEN', resolution: null, resolutionNote: null, resolvedAt: null, reportCount: 1, snapshot: 'İncelenmesi istenen yorum metni burada durur.', createdAt: at, reviewer: null,
  reports: [{ __typename: 'ModerationReport', reason: 'HARASSMENT', note: 'Kırıcı bir dil kullanıyor.', reporter: 'okur', createdAt: at }], appeal: null,
  assessment: { __typename: 'ModerationAssessment', rationale: 'Yorum bir kişiyi aşağılıyor.', findings: [{ __typename: 'ModerationFinding', category: 'PROFANITY', severity: 'HIGH', confidence: 0.86, spans: ['yorum metni'] }] } };
const decision = { __typename: 'MyModerationCase', id: 'k1', targetType: 'COMMENT', state: 'RESOLVED', resolution: 'REMOVED', resolutionNote: 'Hakaret içeriyor.', resolvedAt: at, snapshot: 'Kaldırılan yorum', canAppeal: true, appealText: null, appealAccepted: null, appealNote: null, createdAt: at };
const term = (id, slug, name) => ({ __typename: 'ClassificationTerm', id, slug, name, isActive: true });
const empty = names => Object.fromEntries(names.split(' ').map(name => [name, null]));
const book = { ...empty('isbn printedAuthor publisher publicationYear publicationStatus purchaseUrl originalTitle translator preparedBy editionNumber coverDesigner pageDesigner printingPlace publicationEvidenceUrl reviewNote canEditContent submittedBy myClaim myEditRequest publishDate format targetAudience stats'),
  __typename: 'Book', id: 'b1', publicPath: '/kitap/deniz-feneri', kind: 'DIGITAL', title: 'Deniz Feneri', description: 'Bir roman', imageUrl: '', genres: [], classificationTags: [], narrativeFeatures: [], contentWarnings: [], classificationStatus: 'COMPLETE',
  pageCount: 1, authorId: user.id, author: user, commentCount: 0, likedBy: [], comments: [], tags: [], status: 'WRITING', digitalStatus: 'PUBLISHED', writingStatus: 'WRITING',
  chapters: [{ __typename: 'Chapter', id: 'ch1', title: 'Fırtına', content: '<p>Gece boyunca rüzgâr dinmedi.</p>', music: null, isHidden: false, canReadContent: true, accessStatus: 'READABLE', wordCount: 4, publishAt: null, scheduleState: null, createdAt: at, pageCount: 1 }] };
const suggestion = (warning, reason) => ({ __typename: 'ChapterWarningSuggestion', warning, chapters: [{ __typename: 'ChapterWarningSource', chapterId: 'ch1', title: 'Fırtına', reason }] });

async function mockApi(page) {
  await page.addInitScript(user => {
    localStorage.setItem('token', `fixture.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }))}.fixture`);
    localStorage.setItem('user', JSON.stringify(user)); localStorage.setItem('userId', user.id);
  }, user);
  const sent = [];
  let suggestions = [suggestion(term('w1', 'siddet', 'Şiddet'), 'Ayrıntılı kavga sahneleri var.'), suggestion(term('w2', 'agir-dil', 'Ağır Dil'), null)];
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.hostname === '127.0.0.1' && url.port === '3100') return route.continue();
    if (url.hostname !== '127.0.0.1' || url.port !== '5001') return route.abort();
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const { operationName: operation, variables } = request.postDataJSON();
    if (['AddSessionEntry', 'ReportContent'].includes(operation)) sent.push({ operation, variables });
    if (operation === 'AddSessionEntry' && !variables.maskPersonalInfo) return route.fulfill({ headers, json: { data: null,
      errors: [{ message: 'Kişisel bilgi paylaşmak üzeresin: telefon numarası. Bu bilgiyi metinden çıkar ya da gizlenmiş olarak yayımla.', extensions: { code: 'PERSONAL_INFO_CONFIRM', types: ['PHONE'] } }] } });
    if (operation === 'RespondChapterWarningSuggestion') {
      suggestions = suggestions.filter(item => item.warning.id !== variables.warningId);
      return route.fulfill({ headers, json: { data: { respondChapterWarningSuggestion: { __typename: 'Book', id: 'b1', contentWarnings: variables.accept ? [term('w1', 'siddet', 'Şiddet')] : [] } } } });
    }
    const responses = {
      GetBookById: { getBookById: book }, ChapterWarningSuggestions: { chapterWarningSuggestions: suggestions },
      ResolvePublicRoute: { resolvePublicRoute: { __typename: 'PublicRoute', id: 'room', path: session.publicPath, chapterId: null } },
      Me: { me: user }, GetSession: { getSession: session }, GetSessionEntries: { getSessionEntries: [entry] },
      GetUnreadNotificationCount: { getUnreadNotificationCount: 0 }, GetUnreadMessageCount: { getUnreadMessageCount: 0 },
      GetCommunityConfig: { getCommunityConfig: { email: '', phone: '', socials: {} } }, FooterFeatures: { appFeatures: { __typename: 'AppFeatures', subscriptions: false, packagePreview: false, roadmap: false } },
      AddSessionEntry: { addSessionEntry: { ...entry, id: 'entry-2', content: 'Ara beni: [telefon gizlendi]', underReview: true, user } },
      ReportContent: { reportContent: { __typename: 'ReportResult', alreadyReported: false } },
      ModerationQueue: { moderationQueue: { __typename: 'ModerationPage', total: 1, page: 1, totalPages: 1, openCount: 1, appealedCount: 0, items: [moderationCase] } },
      MyModerationCases: { myModerationCases: { __typename: 'MyModerationPage', total: 1, page: 1, totalPages: 1, items: [decision] } },
    };
    return route.fulfill({ headers, json: { data: responses[operation] || {} } });
  });
  return sent;
}
const fits = async page => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

test('a phone number asks before publishing, and the held text is marked for its writer', async ({ page }, testInfo) => {
  const sent = await mockApi(page);
  await page.goto('/sessions/room');
  await page.getByPlaceholder('Düşüncelerini yaz...').fill('Ara beni: 0532 000 00 00');
  await page.getByRole('button', { name: 'Paylaş', exact: true }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Kişisel bilgi paylaşmak üzeresin' });
  await expect(dialog).toContainText('telefon numarası');
  await page.screenshot({ path: testInfo.outputPath('kisisel-bilgi.png') });
  await dialog.getByRole('button', { name: 'Gizleyerek yayımla' }).click();
  await expect(page.locator('#entry-entry-2')).toContainText('[telefon gizlendi]');
  await expect(page.locator('#entry-entry-2')).toContainText('İncelemede');
  expect(sent.map(item => Boolean(item.variables.maskPersonalInfo))).toEqual([false, true]);
  await page.screenshot({ path: testInfo.outputPath('oda.png'), fullPage: true });
});

test('a reader reports an entry with a reason', async ({ page }, testInfo) => {
  const sent = await mockApi(page);
  await page.goto('/sessions/room');
  await page.locator('#entry-entry-1').getByRole('button', { name: 'Şikayet et' }).click();
  const dialog = page.getByRole('alertdialog');
  await dialog.getByLabel('Neden').selectOption('HARASSMENT');
  await dialog.getByLabel('Açıklama (isteğe bağlı)').fill('Kırıcı');
  await page.screenshot({ path: testInfo.outputPath('sikayet.png') });
  await dialog.getByRole('button', { name: 'Şikayeti gönder' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('ekibimize ulaştı');
  expect(sent).toEqual([{ operation: 'ReportContent', variables: { targetType: 'SESSION_ENTRY', targetId: 'entry-1', reason: 'HARASSMENT', note: 'Kırıcı' } }]);
});

test('the review queue and the author page fit the screen', async ({ page }, testInfo) => {
  await mockApi(page);
  await page.goto('/admin/moderation');
  await expect(page.getByText('İncelenmesi istenen yorum metni')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Otomatik değerlendirme' })).toContainText('%86 emin');
  await page.screenshot({ path: testInfo.outputPath('kuyruk.png'), fullPage: true });
  await page.goto('/denetim-kararlari#karar-k1');
  await expect(page.locator('#karar-k1')).toBeFocused();
  await page.getByRole('button', { name: 'Karara itiraz et' }).click();
  await fits(page);
  await page.screenshot({ path: testInfo.outputPath('kararlar.png'), fullPage: true });
});

test('an author adds a suggested content warning and declines another', async ({ page, isMobile }, testInfo) => {
  await mockApi(page);
  await page.goto('/dashboard/b1');
  const box = page.getByRole('region', { name: 'İçerik uyarısı önerileri' });
  if (isMobile) await page.getByRole('button', { name: /panel|bölümler/i }).first().click();
  await expect(box).toBeVisible();
  await box.getByText('1 bölüm').first().click();
  await expect(box).toContainText('Ayrıntılı kavga sahneleri var.');
  await box.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('oneriler.png') });
  await box.getByRole('button', { name: 'Şiddet uyarısını kitaba ekle' }).click();
  await expect(box).not.toContainText('Şiddet');
  await box.getByRole('button', { name: 'Ağır Dil uyarısı gerekli değil' }).click();
  await expect(box).toBeHidden();
  await fits(page);
});
