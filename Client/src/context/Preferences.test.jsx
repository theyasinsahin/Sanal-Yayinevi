import React from 'react';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { ReadingPreferencesProvider, useReadingPreferences } from './ReadingPreferencesContext';
import { FiltersProvider, useFilters } from './FiltersContext';
import { ToastProvider, useToast } from './ToastContext';
jest.mock('@mui/icons-material', () => require('../../test-support/icons.cjs'));

beforeEach(() => localStorage.clear());
afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); document.documentElement.style.removeProperty('--reading-font-size'); });
// Old small/medium/large choices carry over as 16/18/20 px; anything else falls back to 18 px.
test.each([['lg', 20, '20px'], ['sm', 16, '16px'], ['26', 26, '26px'], ['40', 18, '18px'], ['invalid', 18, '18px']])('reading preferences restore a saved size %s or fall back to the default', (saved, expected, pixels) => {
  localStorage.setItem('app_font_size', saved);
  const { result } = renderHook(useReadingPreferences, { wrapper: ReadingPreferencesProvider });
  expect(result.current.fontSize).toBe(expected);
  expect(document.documentElement.style.getPropertyValue('--reading-font-size')).toBe(pixels);
  expect(document.documentElement.lang).toBe('tr');
});
test('valid font size changes persist and unsupported values leave the reader unchanged', () => {
  const { result } = renderHook(useReadingPreferences, { wrapper: ReadingPreferencesProvider });
  act(() => result.current.saveFontSize(24));
  expect(result.current.fontSize).toBe(24);
  expect(localStorage.getItem('app_font_size')).toBe('24');
  expect(document.documentElement.style.getPropertyValue('--reading-font-size')).toBe('24px');
  for (const unsupported of ['huge', 13, 33, 20.5]) act(() => result.current.saveFontSize(unsupported));
  expect(result.current.fontSize).toBe(24);
});
test('the reading font defaults to the book serif and a typewriter choice persists on <html>', () => {
  const { result } = renderHook(useReadingPreferences, { wrapper: ReadingPreferencesProvider });
  expect(result.current.readingFont).toBe('book');
  expect(document.documentElement).toHaveAttribute('data-reading-font', 'book');
  act(() => result.current.saveReadingFont('typewriter'));
  expect(localStorage.getItem('app_reading_font')).toBe('typewriter');
  expect(document.documentElement).toHaveAttribute('data-reading-font', 'typewriter');
  act(() => result.current.saveReadingFont('comic'));
  expect(result.current.readingFont).toBe('typewriter');
});
test('a saved typewriter font is restored and an unknown one falls back to the book serif', () => {
  localStorage.setItem('app_reading_font', 'typewriter');
  const { result, unmount } = renderHook(useReadingPreferences, { wrapper: ReadingPreferencesProvider });
  expect(result.current.readingFont).toBe('typewriter');
  unmount();
  localStorage.setItem('app_reading_font', 'gothic');
  expect(renderHook(useReadingPreferences, { wrapper: ReadingPreferencesProvider }).result.current.readingFont).toBe('book');
});
test('unavailable browser storage still allows the reader to initialize', () => {
  jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Blocked'); });
  const { result } = renderHook(useReadingPreferences, { wrapper: ReadingPreferencesProvider });
  expect(result.current.fontSize).toBe(18);
  expect(result.current.readingFont).toBe('book');
});
test('catalog filter updates keep previous search and classification selections', () => {
  const { result } = renderHook(useFilters, { wrapper: FiltersProvider });
  act(() => { result.current.updateFilters('search', 'forest'); result.current.updateFilters('classification', { genres: ['gizem'] }); });
  act(() => result.current.updateFilters('sortBy', 'popular'));
  expect(result.current.filters).toEqual({ search: 'forest', classification: { genres: ['gizem'] }, sortBy: 'popular', funding: 'ALL' });
});
test('notifications coexist and each disappears on its own timer', () => {
  jest.useFakeTimers();
  function Trigger() {
    const { showToast } = useToast();
    return <button onClick={() => { showToast('First', 'success', 1000); showToast('Second', 'info', 2000); }}>Notify</button>;
  }
  render(<ToastProvider><Trigger /></ToastProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'Notify' }));
  expect(screen.getByText('First')).toBeInTheDocument();
  expect(screen.getByText('Second')).toBeInTheDocument();
  act(() => jest.advanceTimersByTime(1100));
  expect(screen.queryByText('First')).not.toBeInTheDocument();
  expect(screen.getByText('Second')).toBeInTheDocument();
  act(() => jest.advanceTimersByTime(1000));
  expect(screen.queryByText('Second')).not.toBeInTheDocument();
});
