import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useQuery } from '@apollo/client';
import WeeklyReportPage, { weekName } from './index';
import { saveBlob } from '../../components/BookExport/download';
import { press, refusal } from '../../components/Publishing/testKit';

jest.mock('@apollo/client', () => ({ ...jest.requireActual('@apollo/client'), useQuery: jest.fn() }));
jest.mock('../../components/Layout/MainLayout', () => ({ MainLayout: ({ children }) => <main>{children}</main> }));
jest.mock('../../components/BookExport/download', () => ({ saveBlob: jest.fn() }));
let answer, asked;
beforeEach(() => {
  asked = null; saveBlob.mockReset();
  answer = { data: { weeklyReportWeeks: ['2026-12-21', '2026-12-14'], weeklyReport: { week: '2026-12-21', minutes: 1250, books: 2, chapters: 9, activeDays: 5, streak: 12, points: 80, hasActivity: true, imageUrl: 'http://localhost:5001/api/reports/abc.png',
    genres: [{ name: 'Roman', minutes: 1000 }, { name: 'Şiir', minutes: 250 }], topBooks: [{ bookId: 'b1', title: 'Fener', minutes: 1000 }, { bookId: null, title: 'Kayıp Kitap', minutes: 250 }],
    badges: [{ name: 'Gece Okuru', icon: '🌙' }], near: [{ name: 'Yüz Bölüm', icon: '📚', remaining: 4, unit: 'bölüm' }], topLine: { text: 'Deniz susunca liman konuşur.', bookId: 'b1', bookTitle: 'Fener', people: 3 },
    previous: { minutes: 1000, chapters: 9, activeDays: 6, points: 20 } } } };
  useQuery.mockImplementation((_, options) => { asked = options.variables; return answer; });
});
const show = path => render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/karne" element={<WeeklyReportPage />} /><Route path="/karne/:week" element={<WeeklyReportPage />} /></Routes></MemoryRouter>);

test('week names join the days and spell out a change of month or year', () => {
  expect([weekName('2026-12-21'), weekName('2026-11-30'), weekName('2026-12-28')]).toEqual(['21 - 27 Aralık 2026', '30 Kasım - 6 Aralık 2026', '28 Aralık 2026 - 3 Ocak 2027']);
});
test('the numbers come with last week, the genres, the books, the line and the badges', () => {
  show('/karne'); expect(asked).toEqual({ week: null });
  expect(screen.getByText('1.250 dk')).toHaveTextContent('önceki haftadan 250 fazla'); expect(screen.getByText('9')).toHaveTextContent('önceki haftayla aynı'); expect(screen.getByText('5')).toHaveTextContent('önceki haftadan 1 az');
  expect(screen.getByRole('link', { name: 'Fener' })).toHaveAttribute('href', '/book-detail/b1'); expect(screen.queryByRole('link', { name: 'Kayıp Kitap' })).toBeNull();
  expect(screen.getByText('Fener · 3 kişiyle paylaştın')).toBeInTheDocument(); expect(screen.getByText(/4 bölüm kaldı/)).toBeInTheDocument();
});
test('an earlier week is opened from the list', () => {
  show('/karne'); fireEvent.change(screen.getByLabelText('Hafta'), { target: { value: '2026-12-14' } }); expect(asked).toEqual({ week: '2026-12-14' });
});
test('the picture is downloaded', async () => {
  const before = global.fetch; global.fetch = jest.fn().mockResolvedValue({ ok: true, blob: async () => 'png' });
  show('/karne/2026-12-21'); await press('Görseli indir');
  expect(global.fetch).toHaveBeenCalledWith('http://localhost:5001/api/reports/abc.png'); expect(saveBlob).toHaveBeenCalledWith('png', 'betik-karne-2026-12-21.png'); global.fetch = before;
});
test('a quiet week is said kindly, without a table of zeros', () => {
  Object.assign(answer.data.weeklyReport, { hasActivity: false, minutes: 0, genres: [], topBooks: [], badges: [], near: [], topLine: null, previous: null });
  show('/karne'); expect(screen.getByText(/Bu hafta okuma kaydın yok/)).toBeInTheDocument(); expect(screen.queryByText('Okuma süresi')).toBeNull(); expect(screen.queryByRole('button', { name: 'Görseli indir' })).toBeNull();
});
test('without the right the package card is shown; when the report is switched off the server says so', () => {
  answer = { error: refusal('ENTITLEMENT_REQUIRED', { entitlement: 'READER_WEEKLY_REPORT', plans: ['READER', 'BUNDLE'] }) }; const { unmount } = show('/karne');
  expect(screen.getByRole('link', { name: 'Paketlere bak' })).toHaveAttribute('href', '/paketler'); unmount();
  answer = { error: refusal('NOT_FOUND', {}, 'Haftalık karne şu anda kapalı.') }; show('/karne'); expect(screen.getByRole('alert')).toHaveTextContent('şu anda kapalı');
});
