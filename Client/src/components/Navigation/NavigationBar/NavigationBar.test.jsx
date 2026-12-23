import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useApolloClient } from '@apollo/client';
import { AuthProvider } from '../../../context/AuthContext';
import { ThemeProvider } from '../../../context/ThemeContext';
import NavigationBar from './index';

jest.mock('@apollo/client', () => ({ ...jest.requireActual('@apollo/client'), useApolloClient: jest.fn() }));
jest.mock('../../../hooks/useMessages', () => ({ useUnreadMessageCount: () => 0 }));
jest.mock('../../Notification/NotificationBell', () => () => null);
jest.mock('@mui/icons-material', () => Object.fromEntries([
  'Menu', 'Close', 'Person', 'Explore', 'Create', 'Login', 'Logout',
  'AppRegistration', 'FormatQuote', 'EmojiEvents', 'Forum', 'MenuBook',
].map(name => [name, () => null])));

let client;
function store(seconds = 3600) {
  const token = `e30.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + seconds }))}.signature`;
  localStorage.setItem('token', token);
  localStorage.setItem('userId', 'reader');
  localStorage.setItem('user', JSON.stringify({ id: 'reader' }));
}
const flush = async () => { await act(async () => { await Promise.resolve(); }); };
const show = () => render(<MemoryRouter><AuthProvider><NavigationBar /></AuthProvider></MemoryRouter>);

beforeEach(() => {
  jest.useFakeTimers(); localStorage.clear();
  client = { query: jest.fn().mockResolvedValue({ data: { me: { id: 'reader' } } }), clearStore: jest.fn().mockResolvedValue() };
  useApolloClient.mockReturnValue(client);
});
afterEach(() => { jest.useRealTimers(); });

test('guests see login links and cannot see desktop or mobile creation controls', async () => {
  show(); await flush();
  expect(screen.getAllByRole('link', { name: 'Giriş Yap' }).length).toBeGreaterThan(0);
  expect(screen.queryAllByRole('link', { name: 'Kitap Oluştur' })).toHaveLength(0);
  expect(screen.queryAllByRole('link', { name: 'Mesajlar' })).toHaveLength(0);
});

test('funding history is absent from both desktop and mobile navigation for signed-in readers', async () => {
  store(); show(); await flush();
  expect(screen.getAllByRole('link', { name: 'Kitap Oluştur' })).toHaveLength(2);
  expect(screen.queryAllByRole('link', { name: /Desteklerim/ })).toHaveLength(0);
});

test.each(['PUBLISHER', 'ADMIN'])('%s sees portal navigation in both desktop and mobile menus', async role => {
  store(); client.query.mockResolvedValue({ data: { me: { id: 'reader', role } } });
  show(); await flush();
  const links = screen.getAllByRole('link', { name: 'Yayınevi Portalı' });
  expect(links).toHaveLength(2);
  links.forEach(link => expect(link).toHaveAttribute('href', '/publisher'));
});

test('members do not see portal navigation', async () => {
  store(); show(); await flush();
  expect(screen.queryByRole('link', { name: 'Yayınevi Portalı' })).not.toBeInTheDocument();
});

test('removing credentials updates both real navigation menus without a page reload', async () => {
  store(); show(); await flush();
  expect(screen.getAllByRole('link', { name: 'Kitap Oluştur' })).toHaveLength(2);
  localStorage.removeItem('token');
  act(() => jest.advanceTimersByTime(1000));
  expect(screen.queryAllByRole('link', { name: 'Kitap Oluştur' })).toHaveLength(0);
  expect(screen.queryAllByRole('link', { name: 'Mesajlar' })).toHaveLength(0);
  expect(screen.queryByRole('button', { name: 'Çıkış Yap' })).not.toBeInTheDocument();
  expect(screen.getAllByRole('link', { name: 'Giriş Yap' })).toHaveLength(2);
  expect(client.clearStore).toHaveBeenCalledTimes(1);
});

test('token expiry removes authenticated navigation while the current screen remains open', async () => {
  store(2); show(); await flush();
  expect(screen.getAllByRole('link', { name: 'Kitap Oluştur' })).toHaveLength(2);
  act(() => jest.advanceTimersByTime(2000));
  expect(screen.queryAllByRole('link', { name: 'Kitap Oluştur' })).toHaveLength(0);
  expect(screen.getAllByRole('link', { name: 'Giriş Yap' })).toHaveLength(2);
});

test('activity ranking stays in both the desktop and mobile navigation', async () => {
  store(); show(); await flush();
  expect(screen.getAllByRole('link', { name: 'Keşfet' })).toHaveLength(2);
  const links = screen.getAllByRole('link', { name: 'Aktiflik Tablosu' });
  expect(links).toHaveLength(2);
  links.forEach(link => expect(link).toHaveAttribute('href', '/leaderboard'));
});

test('a signed-out visitor can switch the theme from the navbar and the choice is kept', async () => {
  jest.useRealTimers();
  document.documentElement.removeAttribute('data-theme');
  render(<MemoryRouter><ThemeProvider><AuthProvider><NavigationBar /></AuthProvider></ThemeProvider></MemoryRouter>);
  expect(screen.queryByText('Kitap Oluştur')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Koyu temaya geç' }));
  expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  expect(localStorage.getItem('app_theme')).toBe('dark');
  fireEvent.click(screen.getByRole('button', { name: 'Açık temaya geç' }));
  expect(document.documentElement).toHaveAttribute('data-theme', 'light');
  expect(localStorage.getItem('app_theme')).toBe('light');
});

test('the logo scrolls to the top on the home page and only links there from other pages', async () => {
  const scrollTo = jest.spyOn(window, 'scrollTo').mockImplementation(() => {});
  const at = path => render(<MemoryRouter initialEntries={[path]}><AuthProvider><NavigationBar /></AuthProvider></MemoryRouter>);
  const { unmount } = at('/'); await flush();
  fireEvent.click(screen.getByRole('link', { name: /Betik/ }));
  expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
  unmount(); scrollTo.mockClear();
  at('/quotes'); await flush();
  fireEvent.click(screen.getByRole('link', { name: /Betik/ }));
  expect(scrollTo).not.toHaveBeenCalled();
  scrollTo.mockRestore();
});

test('the mobile sections are plain names without numbers', async () => {
  show(); await flush();
  for (const name of ['Keşfet', 'Alıntılar', 'Basılı Kitaplar', 'Aktiflik Tablosu', 'Odalar']) {
    for (const link of screen.getAllByRole('link', { name })) expect(link).toHaveTextContent(new RegExp(`^${name}$`));
  }
});
