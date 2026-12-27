const { test, expect } = require('@playwright/test');
const { at, fits, mockServer, typed } = require('./publishing-fixtures.cjs');

const host = typed('User', { id: 'host', username: 'evsahibi', fullName: 'Ev Sahibi', email: 'host@example.test', role: 'USER', profilePicture: '' });
const ela = typed('User', { id: 'ela', username: 'ela', fullName: 'Ela Ak', profilePicture: '' });
const HOST = ['HOST_SCHEDULE', 'HOST_COHOST', 'HOST_ROOM_STATS', 'HOST_ARCHIVE', 'HOST_ROOM_PAGE', 'HOST_MULTI_ROOMS', 'HOST_PRIVATE_ROOMS'];
const soon = new Date(Date.now() + 2 * 86400000).toISOString();
const meeting = values => typed('SessionEvent', { id: 'e1', title: 'İlk bölümü konuşuyoruz', startsAt: soon, durationMinutes: 60, isCanceled: false, reminded: false, reminderCount: 4, ...values });
const room = typed('Session', { id: '64b000000000000000000001', publicPath: '/oturum/okuma-odasi', title: 'Okuma odası', description: 'Her hafta bir bölüm.', coverImageUrl: '', type: 'OPEN', purpose: 'ROOM', isActive: true, tags: ['roman'], participantCount: 3, viewerCanEnter: true,
  createdAt: at, updatedAt: at, createdBy: { ...ela, id: 'host', username: 'evsahibi', fullName: 'Ev Sahibi' }, rules: 'Spoiler verme.', viewerRole: 'OWNER', coHosts: [ela] });
const answers = (events, extra = {}) => ({
  GetSession: () => ({ getSession: room }), GetSessions: () => ({ getSessions: [room] }), ResolvePublicRoute: () => ({ resolvePublicRoute: typed('PublicRoute', { id: room.id, path: room.publicPath }) }),
  MyEntitlements: () => ({ me: typed('User', { id: 'host', entitlements: HOST }) }), GetSessionEntries: () => ({ getSessionEntries: [] }),
  SessionEvents: () => ({ sessionEvents: events }), UpcomingSessionEvents: () => ({ upcomingSessionEvents: events.map(event => ({ ...event, session: room })) }),
  SessionNotes: () => ({ sessionNotes: [typed('SessionNote', { id: 'n1', text: 'Kahramanın geri dönüşünü konuştuk.', publishedAt: at, createdAt: at, event: null, author: ela })] }),
  SessionStats: () => ({ sessionStats: typed('SessionStats', { messages: 48, participants: 9, recentParticipants: 6, firstMessageAt: at, lastMessageAt: soon, spanMinutes: 220, plannedMinutes: 120, events: [typed('SessionEventStats', { messages: 20, participants: 7, event: meeting({ id: 'e0', title: 'Tanışma', startsAt: at }) })] }) }),
  SessionAllowance: () => ({ sessionAllowance: typed('SessionAllowance', { canOpen: true, needsApproval: false, closed: false, unlimited: true, types: ['OPEN', 'FOLLOWERS_ONLY', 'PRIVATE'], nextAt: null }) }),
  ...extra,
});

test('a host plans a meeting and reads the numbers of the room', async ({ page }, testInfo) => {
  const events = [];
  const calls = await mockServer(page, host, answers(events, {
    ScheduleSessionEvent: ({ input }) => { const event = meeting({ title: input.title, startsAt: input.startsAt, reminderCount: 0 }); events.push(event); return { scheduleSessionEvent: event }; },
  }));
  await page.goto(`/sessions/${room.id}`);
  // The room starts right under the site header, without an empty band.
  const back = page.getByRole('button', { name: 'Odalara Dön' }); await expect(back).toBeVisible();
  const [bar, top] = await Promise.all([page.locator('.navigation-bar').first().boundingBox(), back.boundingBox()]);
  expect(top.y - bar.y - bar.height).toBeGreaterThanOrEqual(0); expect(top.y - bar.y - bar.height).toBeLessThan(40);
  await page.getByRole('button', { name: 'Oturum planla' }).click();
  await page.getByLabel('Oturum başlığı').fill('İkinci buluşma');
  await fits(page); await page.screenshot({ path: testInfo.outputPath('oda-planlama.png'), fullPage: true });
  await page.getByRole('button', { name: 'Kaydet' }).click();
  await expect(page.getByRole('region', { name: 'Oturumlar', exact: true })).toContainText('İkinci buluşma');
  expect(calls.find(call => call.operationName === 'ScheduleSessionEvent').variables.input).toMatchObject({ title: 'İkinci buluşma', durationMinutes: 60 });
  await page.getByRole('button', { name: 'İstatistikler' }).click();
  await expect(page.getByRole('region', { name: 'Oda yönetimi' })).toContainText('Kimin odada olduğu izlenmez');
  await fits(page); await page.screenshot({ path: testInfo.outputPath('oda-istatistik.png'), fullPage: true });
});

test('the list of rooms shows the next meetings and takes a reminder', async ({ page }, testInfo) => {
  const calls = await mockServer(page, host, answers([meeting()], { SetSessionEventReminder: () => ({ setSessionEventReminder: meeting({ reminded: true, reminderCount: 5 }) }) }));
  await page.goto('/odalar');
  await page.getByRole('button', { name: 'Hatırlat', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Hatırlatma kurulu' })).toBeVisible();
  expect(calls.find(call => call.operationName === 'SetSessionEventReminder').variables).toMatchObject({ id: 'e1', on: true });
  await fits(page); await page.screenshot({ path: testInfo.outputPath('odalar.png'), fullPage: true });
});
