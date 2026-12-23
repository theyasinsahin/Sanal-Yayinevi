import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider } from './ThemeContext';
import ThemeSwitch from '../components/UI/ThemeSwitch';
import Logo from '../components/Logo';

let systemDark, listeners;
beforeEach(() => {
  localStorage.clear(); listeners = [];
  document.head.innerHTML = '<meta name="theme-color" content="#f7f3ea">';
  systemDark = false;
  window.matchMedia = jest.fn(() => ({
    get matches() { return systemDark; },
    addEventListener: (_, listener) => listeners.push(listener), removeEventListener: (_, listener) => { listeners = listeners.filter(item => item !== listener); },
  }));
});
const show = () => render(<ThemeProvider><ThemeSwitch /><Logo /></ThemeProvider>);
const theme = () => document.documentElement.getAttribute('data-theme');
const barColor = () => document.head.innerHTML.match(/content="([^"]+)"/)[1];

test('system is the default and follows the device while the page is open', () => {
  show();
  expect(screen.getByRole('radio', { name: 'Sistem' })).toBeChecked();
  expect(theme()).toBe('light');
  act(() => { systemDark = true; listeners.forEach(listener => listener({ matches: true })); });
  expect(theme()).toBe('dark');
  act(() => { systemDark = false; listeners.forEach(listener => listener({ matches: false })); });
  expect(theme()).toBe('light');
});

test('choosing a theme applies it at once, keeps it, and ignores the device afterwards', () => {
  show();
  fireEvent.click(screen.getByRole('radio', { name: 'Koyu' }));
  expect(theme()).toBe('dark');
  expect(localStorage.getItem('app_theme')).toBe('dark');
  act(() => { systemDark = false; listeners.forEach(listener => listener({ matches: false })); });
  expect(theme()).toBe('dark');
  fireEvent.click(screen.getByRole('radio', { name: 'Açık' }));
  expect(theme()).toBe('light');
  expect(screen.getByRole('radio', { name: 'Açık' })).toBeChecked();
});

test('a saved choice is used on the next visit', () => {
  localStorage.setItem('app_theme', 'dark');
  show();
  expect(screen.getByRole('radio', { name: 'Koyu' })).toBeChecked();
  expect(theme()).toBe('dark');
  expect(barColor()).toBe('#17140f');
});

test('another tab changing the choice is picked up', () => {
  show();
  localStorage.setItem('app_theme', 'dark');
  act(() => { window.dispatchEvent(new StorageEvent('storage', { key: 'app_theme' })); });
  expect(theme()).toBe('dark');
});

test('the logo turns white on the dark theme', () => {
  show();
  expect(screen.getByRole('img', { name: 'Betik logosu' })).toHaveAttribute('src', '/images/logo/betik-yazi.svg');
  fireEvent.click(screen.getByRole('radio', { name: 'Koyu' }));
  expect(screen.getByRole('img', { name: 'Betik logosu' })).toHaveAttribute('src', '/images/logo/betik-yazi-beyaz.svg');
});

test('when storage is blocked the choice still applies for this visit', () => {
  jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
  show();
  fireEvent.click(screen.getByRole('radio', { name: 'Koyu' }));
  expect(theme()).toBe('dark');
  jest.restoreAllMocks();
});
