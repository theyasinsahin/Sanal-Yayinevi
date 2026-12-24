import React from 'react';
import { MockedProvider } from '@apollo/client/testing';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AdminModeration from '.';
import { MODERATION_QUEUE, RESOLVE_MODERATION_APPEAL, RESOLVE_MODERATION_CASE } from '../../../graphql/moderation';

jest.mock('../../../components/Admin/AdminLayout', () => ({ __esModule: true, default: ({ title, children }) => <main><h1>{title}</h1>{children}</main> }));

const person = { __typename: 'ModerationPerson', id: 'u1', username: 'yazar', fullName: 'Yazar Kişi' };
const item = (changes = {}) => ({ __typename: 'ModerationCase', id: 'k1', targetType: 'COMMENT', targetId: 'c1', targetState: 'HELD', place: {}, book: { __typename: 'ModerationBook', id: 'b1', title: 'Kitap' },
  author: person, source: 'USER_REPORT', categories: ['HATE'], priority: 2, state: 'OPEN', resolution: null, resolutionNote: null, resolvedAt: null, reportCount: 1, snapshot: 'İncelenen metin',
  createdAt: '2026-12-24T09:00:00.000Z', reviewer: null, reports: [{ __typename: 'ModerationReport', reason: 'HATE', note: 'Kırıcı', reporter: 'okur', createdAt: '2026-12-24T09:00:00.000Z' }], appeal: null, assessment: null, ...changes });
const queue = (view, items, counts = {}) => ({ request: { query: MODERATION_QUEUE, variables: { view, page: 1 } },
  result: { data: { moderationQueue: { __typename: 'ModerationPage', total: items.length, page: 1, totalPages: 1, openCount: 0, appealedCount: 0, items, ...counts } } } });
const show = mocks => render(<MockedProvider mocks={mocks}><MemoryRouter><AdminModeration /></MemoryRouter></MockedProvider>);

test('shows the context of a case, asks for a reason before removing and then refreshes the queue', async () => {
  const removed = item({ state: 'RESOLVED', resolution: 'REMOVED', targetState: 'REMOVED', resolutionNote: 'Nefret söylemi içeriyor.', reviewer: person, resolvedAt: '2026-12-24T10:00:00.000Z' });
  show([queue('OPEN', [item()], { openCount: 1 }),
    { request: { query: RESOLVE_MODERATION_CASE, variables: { id: 'k1', note: 'Nefret söylemi içeriyor.', action: 'REMOVE' } }, result: { data: { resolveModerationCase: removed } } },
    queue('OPEN', [])]);
  expect(await screen.findByText('İncelenen metin')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Bekleyenler (1)' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByText('Yüksek')).toBeInTheDocument();
  expect(screen.getByText('Kullanıcı şikayeti')).toBeInTheDocument();
  expect(screen.getByText(/@okur/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'İçeriği yerinde gör' })).toHaveAttribute('href', '/book-detail/b1#comment-c1');
  fireEvent.click(screen.getByRole('button', { name: 'Kaldır' }));
  expect(screen.getByRole('alert')).toHaveTextContent('en az 5 karakter');
  fireEvent.change(screen.getByLabelText(/Kullanıcıya not/), { target: { value: 'Nefret söylemi içeriyor.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Kaldır' }));
  expect(await screen.findByText('İçerik kaldırıldı ve sahibine bildirildi.')).toBeInTheDocument();
  expect(await screen.findByText('İnceleme bekleyen içerik yok.')).toBeInTheDocument();
});

test('a removed content can be restored from the resolved list', async () => {
  const removed = item({ state: 'RESOLVED', resolution: 'REMOVED', targetState: 'REMOVED', reviewer: person, resolvedAt: '2026-12-24T10:00:00.000Z' });
  show([queue('OPEN', []), queue('RESOLVED', [removed]),
    { request: { query: RESOLVE_MODERATION_CASE, variables: { id: 'k1', note: 'Yanlış karardı.', action: 'RESTORE' } }, result: { data: { resolveModerationCase: { ...removed, resolution: 'RESTORED' } } } },
    queue('RESOLVED', [])]);
  await screen.findByText('İnceleme bekleyen içerik yok.');
  fireEvent.click(screen.getByRole('button', { name: 'Sonuçlananlar' }));
  fireEvent.change(await screen.findByLabelText('Kullanıcıya not'), { target: { value: 'Yanlış karardı.' } });
  expect(screen.queryByRole('button', { name: 'Kaldır' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Geri getir' }));
  expect(await screen.findByText('İçerik geri getirildi.')).toBeInTheDocument();
});

test('an appeal is answered with a note, and a refusal by the server stays on the card', async () => {
  const appealed = item({ state: 'APPEALED', resolution: 'REMOVED', targetState: 'REMOVED', reviewer: person, resolvedAt: '2026-12-24T10:00:00.000Z',
    appeal: { __typename: 'ModerationAppeal', text: 'Bu alaycı bir dildi.', createdAt: '2026-12-24T11:00:00.000Z', accepted: null, note: null, resolvedAt: null, sameReviewer: null, reviewer: null } });
  show([queue('OPEN', []), queue('APPEALED', [appealed], { appealedCount: 1 }),
    { request: { query: RESOLVE_MODERATION_APPEAL, variables: { id: 'k1', note: 'Karar değişmedi.', accept: false } }, error: new Error('Başka bir yönetici sonuçlandırmalı.') }]);
  await screen.findByText('İnceleme bekleyen içerik yok.');
  fireEvent.click(screen.getByRole('button', { name: /İtirazlar/ }));
  expect(await screen.findByText('Bu alaycı bir dildi.')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Kullanıcıya not'), { target: { value: 'Karar değişmedi.' } });
  fireEvent.click(screen.getByRole('button', { name: 'İtirazı reddet' }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Başka bir yönetici'));
});

test('explains why the classifier flagged a text', async () => {
  show([queue('OPEN', [item({ source: 'AUTO_LLM', reportCount: 0, reports: [], assessment: { __typename: 'ModerationAssessment', rationale: 'Bir grubu hedef alıyor.',
    findings: [{ __typename: 'ModerationFinding', category: 'HATE', severity: 'HIGH', confidence: 0.9, spans: ['hedef sözler'] }] } })])]);
  const box = await screen.findByRole('region', { name: 'Otomatik değerlendirme' });
  expect(box).toHaveTextContent('Bir grubu hedef alıyor.');
  expect(box).toHaveTextContent('Nefret söylemi: yüksek, %90 emin (“hedef sözler”)');
});
