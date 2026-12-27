import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useQuery } from '@apollo/client';
import YearInReviewPage from './index';
import { saveBlob } from '../../components/BookExport/download';
import { press, refusal } from '../../components/Publishing/testKit';

jest.mock('@apollo/client', () => ({ ...jest.requireActual('@apollo/client'), useQuery: jest.fn() }));
jest.mock('../../components/Layout/MainLayout', () => ({ MainLayout: ({ children }) => <main>{children}</main> }));
jest.mock('../../components/BookExport/download', () => ({ saveBlob: jest.fn() }));
let answer, asked, review;
beforeEach(() => {
  saveBlob.mockReset();
  review = { year: 2027, final: true, hasActivity: true, minutes: 12500, books: 14, chapters: 160, finishedBooks: 6, activeDays: 210, longestStreak: 41, points: 3100, imageUrl: 'http://localhost:5001/api/reports/yil/abc/okur.png', authorImageUrl: 'http://localhost:5001/api/reports/yil/abc/yazar.png',
    genres: [{ name: 'Roman', minutes: 12500 }], topBooks: [{ bookId: 'b1', title: 'Fener', minutes: 900 }], badges: [{ name: 'Gece Okuru', icon: '🌙' }], topLine: { text: 'Deniz susunca liman konuşur.', bookId: null, bookTitle: 'Kayıp Kitap', people: 3 },
    quotes: [{ text: 'Gece uzundu.', bookId: 'b1', bookTitle: 'Fener', likes: 12 }], author: { chapters: 9, readers: 240, finished: 31 } };
  answer = { data: { yearInReviewYears: [2028, 2027], yearInReview: review } };
  useQuery.mockImplementation((_, options) => { asked = options.variables; return answer; });
});
const show = path => render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/yilin" element={<YearInReviewPage />} /><Route path="/yilin/:year" element={<YearInReviewPage />} /></Routes></MemoryRouter>);

test('shows the year, its lines and what the author’s readers did', () => {
  show('/yilin'); expect(asked).toEqual({ year: null });
  expect(screen.getByText('210')).toBeInTheDocument(); expect(screen.getByText('41 gün')).toBeInTheDocument(); expect(screen.getByText('240 kişi')).toBeInTheDocument();
  expect(screen.getByText(/12 beğeni/)).toBeInTheDocument(); expect(screen.queryByRole('link', { name: 'Kayıp Kitap' })).toBeNull(); expect(screen.queryByText(/ocak ayında/)).toBeNull();
  fireEvent.change(screen.getByLabelText('Yıl'), { target: { value: '2028' } }); expect(asked).toEqual({ year: 2028 });
});
test('the December edition says what is still missing; few readers are not counted out loud', () => {
  Object.assign(review, { final: false, authorImageUrl: null, author: { chapters: 9, readers: null, finished: null } }); show('/yilin/2027');
  expect(asked).toEqual({ year: 2027 }); expect(screen.getByText(/ocak ayında eklenecek/)).toBeInTheDocument(); expect(screen.getByText(/5 okurdan sonra görünür/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Yazar kartını indir' })).toBeNull();
});
test('both cards are downloaded', async () => {
  const before = global.fetch; global.fetch = jest.fn().mockResolvedValue({ ok: true, blob: async () => 'png' });
  show('/yilin'); await press('Okur kartını indir'); await press('Yazar kartını indir');
  expect(global.fetch.mock.calls.map(([url]) => url)).toEqual([review.imageUrl, review.authorImageUrl]); expect(saveBlob.mock.calls.map(([, name]) => name)).toEqual(['betik-2027-okuma-yilim.png', 'betik-2027-yazarlik-yilim.png']);
  global.fetch.mockResolvedValue({ ok: false }); await press('Okur kartını indir'); expect(screen.getByRole('alert')).toHaveTextContent('hazırlanamadı'); global.fetch = before;
});
test('an empty year has no table of zeros and nothing to share', () => {
  Object.assign(review, { hasActivity: false, minutes: 0, genres: [], topBooks: [], badges: [], quotes: [], topLine: null, author: null }); show('/yilin');
  expect(screen.getByText(/Bu yıl için bir kayıt yok/)).toBeInTheDocument(); expect(screen.queryByRole('button')).toBeNull();
});
test('not open yet, early for Yerli members, and failed', () => {
  answer = { error: refusal('FEATURE_DISABLED', {}, 'Yılın özeti henüz açık değil.') }; const view = show('/yilin'); expect(screen.getByRole('alert')).toHaveTextContent('henüz açık değil'); view.unmount();
  answer = { error: refusal('ENTITLEMENT_REQUIRED', { entitlement: 'EARLY_ACCESS', plans: ['BUNDLE'] }) }; const { unmount } = show('/yilin'); expect(screen.getByRole('complementary', { name: 'Paket gerekiyor' })).toHaveTextContent('yakında herkese ücretsiz'); unmount();
  answer = { error: new Error('Failed to fetch') }; show('/yilin'); expect(screen.getByRole('alert')).toHaveTextContent('Özet yüklenemedi');
});
