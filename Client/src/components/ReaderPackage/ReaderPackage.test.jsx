import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useMutation, useQuery } from '@apollo/client';
import ReaderTools from './ReaderTools';
import ReaderAppearance from './ReaderAppearance';
import PersonalPicks from './PersonalPicks';
import { PersonalRecommendationsSwitch, WeeklyReportSwitch } from './ReaderSwitches';
import { ThemeProvider } from '../../context/ThemeContext';
import * as docs from '../../graphql/readerPackage';
import { press, refusal, settle, type } from '../Publishing/testKit';

jest.mock('@apollo/client', () => ({ ...jest.requireActual('@apollo/client'), useQuery: jest.fn(), useMutation: jest.fn() }));
jest.mock('../Books/BookGrid', () => ({ __esModule: true, default: ({ recommendations }) => <ul>{recommendations.map(item => <li key={item.book.id}>{item.book.title}: {item.reason}</li>)}</ul> }));
const ALL = ['READER_QUOTE_NOTEBOOK', 'READER_WEEKLY_REPORT', 'READER_GOALS', 'READER_THEMES', 'READER_AI_RECOMMENDATIONS'];
const goal = { id: 'g1', period: 'WEEKLY', kind: 'MINUTES', target: 120, value: 90, periodEndsAt: '2026-12-27T21:00:00Z', endsAt: null, measurable: true, past: [{ startsAt: '2026-12-13T21:00:00Z', value: 130, reached: true }, { startsAt: '2026-12-06T21:00:00Z', value: 10, reached: false }] };
let calls, features, me, goals, picks;
beforeEach(() => {
  calls = new Map(); goals = [goal]; picks = null; localStorage.clear();
  features = { subscriptions: true, weeklyReport: true, aiRecommendations: true };
  me = { id: 'u1', entitlements: ALL, personalRecommendations: false, notificationSettings: { emailWeeklyReport: true }, readerAppearance: null };
  useQuery.mockImplementation((query, options = {}) => ({ refetch: jest.fn().mockResolvedValue({}), data: options.skip ? undefined
    : query === docs.READING_GOALS ? { readingGoals: goals } : query === docs.PERSONAL_RECOMMENDATIONS ? { personalRecommendations: picks } : { appFeatures: features, me } }));
  useMutation.mockImplementation(query => { if (!calls.has(query)) calls.set(query, jest.fn().mockResolvedValue({})); return [calls.get(query), { loading: false }]; });
});
const show = element => render(<MemoryRouter>{element}</MemoryRouter>);

describe('the corner on the own profile', () => {
  test('shows progress and the last day of the period, and sets a new goal', async () => {
    show(<ReaderTools />);
    expect(screen.getByRole('progressbar', { name: 'Haftalık 120 dakika' })).toHaveAttribute('aria-valuenow', '90');
    expect(screen.getByText(/27 Aralık gününe kadar/)).toBeInTheDocument(); expect(screen.getByText('Önceki 2 dönemin 1 tanesinde hedefe ulaştın.')).toBeInTheDocument();
    await press('Hedef ekle'); type('Ne sayılsın?', 'BOOKS'); expect(screen.getByLabelText('Hedef')).toHaveValue(1);
    type('Ne sıklıkla?', 'MONTHLY'); type('Hedef', '3'); type('Süre', '100'); await press('Hedefi kaydet');
    expect(calls.get(docs.SET_READING_GOAL)).toHaveBeenCalledWith({ variables: { kind: 'BOOKS', period: 'MONTHLY', target: 3, days: 100 } });
  });
  test('removing a goal asks first', async () => {
    show(<ReaderTools />); await press(/hedefini kaldır/); expect(calls.get(docs.REMOVE_READING_GOAL)).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Kaldır' })); await settle(); expect(calls.get(docs.REMOVE_READING_GOAL)).toHaveBeenCalledWith({ variables: { id: 'g1' } });
  });
  test('without the package old goals stay readable beside the package card', () => {
    me.entitlements = []; show(<ReaderTools />); expect(screen.getByText('Haftalık 120 dakika')).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: 'Paket gerekiyor' })).toBeInTheDocument(); expect(screen.queryByRole('button', { name: 'Hedef ekle' })).toBeNull();
  });
  test('the year in review stays a surprise', () => {
    features.yearInReview = true; show(<ReaderTools />);
    expect(screen.getAllByRole('link').map(link => link.getAttribute('href'))).toEqual(['/defterim', '/karne']);
  });
  test('the roadmap is there for every member when it is open', () => {
    Object.assign(features, { subscriptions: false, weeklyReport: false, roadmap: true }); me.entitlements = []; goals = [];
    show(<ReaderTools />); expect(screen.getByRole('link', { name: /Yol haritası/ })).toHaveAttribute('href', '/yol-haritasi');
  });
  test('before packages are on sale nothing closed is advertised', () => {
    Object.assign(features, { subscriptions: false, weeklyReport: false }); me.entitlements = []; goals = [];
    const { container } = show(<ReaderTools />); expect(container).toBeEmptyDOMElement();
  });
});

describe('the look of the reader', () => {
  const root = document.documentElement;
  test('a choice is on the page at once, is saved, and leaves with the reader', async () => {
    const { unmount } = show(<ThemeProvider><ReaderAppearance /></ThemeProvider>);
    expect(root).not.toHaveAttribute('data-reader-background');
    fireEvent.click(screen.getByLabelText('Gece')); await settle();
    expect(root).toHaveAttribute('data-reader-background', 'night'); expect(root).toHaveAttribute('data-theme', 'dark');
    expect(calls.get(docs.UPDATE_READER_APPEARANCE)).toHaveBeenCalledWith({ variables: { appearance: { background: 'NIGHT', font: 'LITERATA', spacing: 'NORMAL', width: 'NORMAL' } } });
    fireEvent.click(screen.getByLabelText('Libre Baskerville')); await settle(); expect(root).toHaveAttribute('data-reader-font', 'baskerville');
    unmount(); expect(root).not.toHaveAttribute('data-reader-background'); expect(root).not.toHaveAttribute('data-reader-font');
  });
  test('sepia turns the dark theme off only while the book is open', async () => {
    localStorage.setItem('app_theme', 'dark'); me.readerAppearance = { background: 'SEPIA', font: 'INTER', spacing: 'WIDE', width: 'NARROW' };
    const Page = ({ open }) => <ThemeProvider>{open && <MemoryRouter><ReaderAppearance /></MemoryRouter>}</ThemeProvider>;
    const { rerender } = render(<Page open />); expect(root).toHaveAttribute('data-theme', 'light');
    rerender(<Page open={false} />); expect(root).toHaveAttribute('data-theme', 'dark');
  });
  test('a failed save goes back; without the right there is only the package card', async () => {
    const { unmount } = show(<ReaderAppearance />); calls.get(docs.UPDATE_READER_APPEARANCE).mockRejectedValue(new Error('Bağlantı yok.'));
    fireEvent.click(screen.getByLabelText('Sepya')); await settle(); expect(root).not.toHaveAttribute('data-reader-background'); expect(screen.getByRole('alert')).toHaveTextContent('Bağlantı yok.'); unmount();
    me.entitlements = []; show(<ReaderAppearance />); expect(screen.getByText(/Koyu tema ve yazı boyutu herkese açık/)).toBeInTheDocument(); expect(screen.queryByLabelText('Sepya')).toBeNull();
  });
});

describe('settings', () => {
  const showToast = jest.fn(); beforeEach(() => showToast.mockReset());
  test('the weekly e-mail is switched off on its own', async () => {
    show(<WeeklyReportSwitch showToast={showToast} />); fireEvent.click(screen.getByLabelText('Haftalık okuma karnesi')); await settle();
    expect(calls.get(docs.SAVE_WEEKLY_REPORT_EMAIL)).toHaveBeenCalledWith({ variables: { settings: { emailWeeklyReport: false } } });
  });
  test('personal recommendations explain what a refusal needs', async () => {
    show(<PersonalRecommendationsSwitch showToast={showToast} />); calls.get(docs.SET_PERSONAL_RECOMMENDATIONS).mockRejectedValue(refusal('BIRTH_DATE_REQUIRED'));
    fireEvent.click(screen.getByLabelText('Okuma geçmişime göre öneri hazırla')); await settle(); expect(showToast).toHaveBeenCalledWith(expect.stringContaining('gerçek doğum tarihini'), 'error');
  });
  test('they can be switched off after the package has ended, and are not offered while the feature is closed', () => {
    Object.assign(me, { entitlements: [], personalRecommendations: true }); const { unmount } = show(<PersonalRecommendationsSwitch showToast={showToast} />);
    expect(screen.getByLabelText('Okuma geçmişime göre öneri hazırla')).toBeChecked(); unmount();
    features.aiRecommendations = false; const { container } = show(<PersonalRecommendationsSwitch showToast={showToast} />); expect(container).toBeEmptyDOMElement();
  });
});

describe('personal picks', () => {
  test.each([['PERSONAL', 'Fener: Deniz romanlarını seviyorsun.'], ['PREPARING', /hazırlanıyor/], ['SWITCHED_OFF', 'Ayarlardan aç'], ['UNAVAILABLE', /hazırlanamadı/]])('%s is said plainly', (state, text) => {
    picks = { state, items: [{ book: { id: 'b1', title: 'Fener' }, reason: 'Deniz romanlarını seviyorsun.' }] }; show(<PersonalPicks />); expect(screen.getByText(text)).toBeInTheDocument();
  });
  test.each(['UNDER_AGE', 'CLOSED'])('%s shows nothing above the simple recommendations', state => {
    picks = { state, items: [{ book: { id: 'b1', title: 'Fener' }, reason: '' }] }; const { container } = show(<PersonalPicks />); expect(container).toBeEmptyDOMElement();
  });
});
