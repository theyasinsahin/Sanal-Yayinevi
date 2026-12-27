import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useMutation, useQuery } from '@apollo/client';
import RoomPanels from './RoomPanels';
import Upcoming from './Upcoming';
import Archive from './Archive';
import * as docs from '../../../graphql/sessionHost';
import { MY_ENTITLEMENTS } from '../../../hooks/useEntitlement';
import { press, refusal, settle, type } from '../../Publishing/testKit';

jest.mock('@apollo/client', () => ({ ...jest.requireActual('@apollo/client'), useQuery: jest.fn(), useMutation: jest.fn() }));
const HOST = ['HOST_SCHEDULE', 'HOST_COHOST', 'HOST_ROOM_STATS', 'HOST_ARCHIVE', 'HOST_ROOM_PAGE'];
const soon = new Date(Date.now() + 86400000).toISOString(), before = '2026-01-05T18:00:00Z';
const event = { id: 'e1', title: 'İlk buluşma', startsAt: soon, durationMinutes: 60, isCanceled: false, reminded: false, reminderCount: 4 };
const room = { id: 'r1', title: 'Okuma odası', description: '', rules: 'Saygılı ol.', type: 'OPEN', isActive: true, viewerRole: null, coHosts: [{ id: 'u2', username: 'ela', fullName: 'Ela Ak' }], createdBy: { id: 'u1', username: 'sahip' } };
let answers, calls, results;
beforeEach(() => {
  calls = []; results = new Map();
  answers = new Map([[MY_ENTITLEMENTS, { me: { id: 'u1', entitlements: HOST } }], [docs.SESSION_EVENTS, { sessionEvents: [event, { ...event, id: 'e0', title: 'Geçen hafta', startsAt: before }] }],
    [docs.SESSION_NOTES, { sessionNotes: [{ id: 'n1', text: 'Üç bölüm konuştuk.', publishedAt: before, createdAt: before, event: { id: 'e0', title: 'Geçen hafta' }, author: { id: 'u1', username: 'sahip', fullName: 'Oda Sahibi' } }] }]]);
  useQuery.mockImplementation(query => { const answer = answers.get(query); return answer instanceof Error ? { error: answer } : { data: answer, loading: false, refetch: jest.fn() }; });
  useMutation.mockImplementation(mutation => [async ({ variables }) => { calls.push([mutation, variables]); const result = results.get(mutation); if (result) throw result; return { data: {} }; }, { loading: false }]);
});
const show = (changes = {}, props = {}) => render(<MemoryRouter><RoomPanels session={{ ...room, ...changes }} accessCode={null} signedIn onLeft={() => calls.push(['left'])} {...props} /></MemoryRouter>);

test('a visitor sees the rules, meetings and notes, and asks for a reminder without any package', async () => {
  answers.set(MY_ENTITLEMENTS, { me: { id: 'u9', entitlements: [] } });
  show();
  expect(screen.getByRole('region', { name: 'Oda kuralları' })).toHaveTextContent('Saygılı ol.');
  expect(screen.getByRole('link', { name: 'Ela Ak' })).toBeInTheDocument();
  expect(screen.getByText('Üç bölüm konuştuk.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Oturum planla' })).not.toBeInTheDocument();
  expect(screen.queryByRole('region', { name: 'Oda yönetimi' })).not.toBeInTheDocument();
  await press('Hatırlat');
  expect(calls).toEqual([[docs.SET_REMINDER, { id: 'e1', on: true }]]);
});

test('a guest is asked to sign in for a reminder', () => {
  show({}, { signedIn: false });
  expect(screen.getByText('Hatırlatma için giriş yap.')).toBeInTheDocument();
});

test('the owner plans, cancels and writes a note', async () => {
  show({ viewerRole: 'OWNER' });
  await press('Oturum planla'); type('Oturum başlığı', 'İkinci buluşma'); type('Süre (dakika)', '90'); await press('Kaydet');
  expect(calls[0]).toEqual([docs.SCHEDULE_EVENT, { sessionId: 'r1', input: expect.objectContaining({ title: 'İkinci buluşma', durationMinutes: 90, startsAt: expect.stringMatching(/Z$/) }) }]);
  await press('İptal et');
  expect(screen.getByRole('alertdialog')).toHaveTextContent('Hatırlatma kuranlara haber gider');
  within(screen.getByRole('alertdialog')).getByRole('button', { name: 'İptal et' }).click(); await settle();
  expect(calls[1]).toEqual([docs.CANCEL_EVENT, { id: 'e1' }]);
  await press('Not ekle'); type('Not', 'Kısa özet'); await press('Taslak olarak sakla');
  expect(calls[2]).toEqual([docs.SAVE_NOTE, { sessionId: 'r1', input: { eventId: null, text: 'Kısa özet', publish: false } }]);
});

test('the owner edits the page and picks co-hosts', async () => {
  show({ viewerRole: 'OWNER' });
  await press('Oda açıklaması ve kuralları'); type('Kurallar', 'Yeni kural'); await press('Kaydet');
  expect(calls[0]).toEqual([docs.UPDATE_PAGE, { sessionId: 'r1', input: { title: 'Okuma odası', description: '', rules: 'Yeni kural' } }]);
  await press('Ortak ev sahipleri'); type('Kullanıcı adı', '@can'); await press('Ekle');
  expect(calls[1]).toEqual([docs.SET_COHOSTS, { sessionId: 'r1', usernames: ['ela', 'can'] }]);
  await press('ela ortaklıktan çıkar');
  expect(calls[2]).toEqual([docs.SET_COHOSTS, { sessionId: 'r1', usernames: [] }]);
});

test('the numbers say how they are counted', async () => {
  answers.set(docs.SESSION_STATS, { sessionStats: { messages: 1240, participants: 18, recentParticipants: 7, firstMessageAt: before, lastMessageAt: soon, spanMinutes: 95, plannedMinutes: 150, events: [{ messages: 12, participants: 5, event: { ...event, startsAt: before } }] } });
  show({ viewerRole: 'OWNER', isActive: false });
  expect(screen.queryByRole('button', { name: 'Oda açıklaması ve kuralları' })).not.toBeInTheDocument();
  await press('İstatistikler');
  expect(screen.getByText('1.240')).toBeInTheDocument(); expect(screen.getByText('2 sa 30 dk')).toBeInTheDocument();
  expect(screen.getByText(/Kimin odada olduğu izlenmez/)).toBeInTheDocument();
});

test('without the package the owner gets the card; a refusal from the server does the same', async () => {
  answers.set(MY_ENTITLEMENTS, { me: { id: 'u1', entitlements: [] } });
  show({ viewerRole: 'OWNER' });
  await press('Oturum planla');
  expect(screen.getByRole('complementary', { name: 'Paket gerekiyor' })).toHaveTextContent('Ev Sahibi ve Betik Yerlisi');
  expect(screen.queryByRole('form', { name: 'Oturum planla' })).not.toBeInTheDocument();
});

test('a co-host leaves, manages no co-hosts and never sees a package card', async () => {
  answers.set(MY_ENTITLEMENTS, { me: { id: 'u2', entitlements: [] } });
  results.set(docs.SCHEDULE_EVENT, new Error('Bu özellik şu an bu odada açık değil.'));
  show({ viewerRole: 'COHOST' });
  expect(screen.queryByRole('button', { name: 'Ortak ev sahipleri' })).not.toBeInTheDocument();
  await press('Oturum planla'); type('Oturum başlığı', 'X'); await press('Kaydet');
  expect(screen.getByRole('alert')).toHaveTextContent('bu odada açık değil');
  expect(screen.queryByRole('complementary', { name: 'Paket gerekiyor' })).not.toBeInTheDocument();
  await press('Ortaklıktan ayrıl');
  expect(calls.at(-1)).toEqual(['left']);
});

test('the calendar and the archive on the list of rooms', () => {
  const session = { id: 'r1', title: 'Okuma odası', publicPath: '/oturum/okuma', type: 'PRIVATE' };
  answers.set(docs.UPCOMING_EVENTS, { upcomingSessionEvents: [{ ...event, session }] });
  const view = render(<MemoryRouter><Upcoming signedIn /></MemoryRouter>);
  expect(screen.getByRole('link', { name: 'Okuma odası' })).toHaveAttribute('href', '/oturum/okuma');
  expect(screen.queryByRole('button', { name: 'Hatırlat' })).not.toBeInTheDocument();
  view.unmount(); answers.set(docs.UPCOMING_EVENTS, { upcomingSessionEvents: [] });
  const { container, unmount } = render(<MemoryRouter><Upcoming signedIn /></MemoryRouter>);
  expect(container).toBeEmptyDOMElement(); unmount();
  answers.set(docs.SESSION_ARCHIVE, { sessionArchive: { total: 1, page: 1, totalPages: 1, items: [{ closedAt: before, messages: 9, noteCount: 2, eventCount: 1, session }] } });
  const utils = render(<MemoryRouter><Archive /></MemoryRouter>);
  expect(screen.getByRole('region', { name: 'Kapanan odalarım' })).toHaveTextContent('9 yazı · 2 not · 1 oturum'); utils.unmount();
  answers.set(docs.SESSION_ARCHIVE, refusal('ENTITLEMENT_REQUIRED', { entitlement: 'HOST_ARCHIVE', plans: ['HOST', 'BUNDLE'] }));
  render(<MemoryRouter><Archive /></MemoryRouter>);
  expect(screen.getByRole('complementary', { name: 'Paket gerekiyor' })).toBeInTheDocument();
});
