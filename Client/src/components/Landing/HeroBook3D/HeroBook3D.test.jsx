import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import HeroBook3D, { canRenderWebGL, heroSceneTier } from './index';
import { useBookFeed } from '../../../hooks/useBookFeed';

jest.mock('../../../hooks/useBookFeed', () => ({ useBookFeed: jest.fn() }));
// WebGL sahnesi jsdom'da çizilemez; yüklenirse test bunu yakalar
// Sahne sahtesi kademeyi gösterir; tıklanınca "yavaş kare" bildirir.
jest.mock('./Book3DScene', () => ({ quality, onSlow }) => (
  <button type="button" data-testid="webgl-scene" data-quality={quality} onClick={onSlow}>sahne</button>
));

const book = (id, title, imageUrl = `https://res.cloudinary.com/demo/image/upload/${id}.jpg`) => ({
  id, title, imageUrl, publicPath: `/kitap/${id}`, author: { fullName: `${title} Yazarı` },
});

const show = books => {
  useBookFeed.mockReturnValue({ books });
  return render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><HeroBook3D /></MemoryRouter>);
};

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); useBookFeed.mockReset(); });

test('requests the same popular page as the featured shelf so the cache is shared', () => {
  show([]);
  expect(useBookFeed).toHaveBeenCalledWith({ sortBy: 'popular' }, true, { limit: 10 });
});

test('jsdom has no WebGL, so the CSS book is used and three.js is never loaded', () => {
  expect(canRenderWebGL()).toBe(false);
  show([book('a', 'Rüzgâr')]);
  act(() => { jest.advanceTimersByTime(3000); });
  expect(screen.queryByTestId('webgl-scene')).not.toBeInTheDocument();
  expect(screen.getByTestId('hero-book-fallback')).toBeInTheDocument();
});

test('the featured book links to its page with a descriptive name', () => {
  show([book('a', 'Rüzgâr'), book('b', 'Deniz')]);
  expect(screen.getByRole('link', { name: 'Öne çıkan kitabı aç: Rüzgâr' })).toHaveAttribute('href', '/kitap/a');
  expect(screen.getByText('Rüzgâr Yazarı')).toBeInTheDocument();
});

test('books with covers come first and the shelf is limited to five', () => {
  show([
    book('no-cover', 'Kapaksız', ''),
    ...['1', '2', '3', '4', '5', '6'].map(id => book(id, `Kitap ${id}`)),
  ]);
  expect(screen.getByRole('link', { name: 'Öne çıkan kitabı aç: Kitap 1' })).toBeInTheDocument();
  expect(screen.getByText('01 / 05')).toBeInTheDocument();
});

test('previous and next buttons move through the shelf and wrap around', () => {
  show([book('a', 'Rüzgâr'), book('b', 'Deniz'), book('c', 'Toprak')]);
  fireEvent.click(screen.getByRole('button', { name: 'Sonraki kitap' }));
  expect(screen.getByRole('link', { name: 'Öne çıkan kitabı aç: Deniz' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Önceki kitap' }));
  fireEvent.click(screen.getByRole('button', { name: 'Önceki kitap' }));
  expect(screen.getByRole('link', { name: 'Öne çıkan kitabı aç: Toprak' })).toBeInTheDocument();
});

test('books advance automatically and the rotation can be paused', () => {
  show([book('a', 'Rüzgâr'), book('b', 'Deniz')]);
  act(() => { jest.advanceTimersByTime(6600); });
  expect(screen.getByRole('link', { name: 'Öne çıkan kitabı aç: Deniz' })).toBeInTheDocument();

  const pause = screen.getByRole('button', { name: 'Kitap geçişini durdur' });
  fireEvent.click(pause);
  expect(screen.getByRole('button', { name: 'Kitap geçişini başlat' })).toHaveAttribute('aria-pressed', 'true');
  act(() => { jest.advanceTimersByTime(20000); });
  expect(screen.getByRole('link', { name: 'Öne çıkan kitabı aç: Deniz' })).toBeInTheDocument();
});

test('a single book shows no rotation controls and no books shows only the placeholder book', () => {
  const { unmount } = show([book('a', 'Rüzgâr')]);
  expect(screen.queryByRole('button', { name: 'Sonraki kitap' })).not.toBeInTheDocument();
  unmount();
  show([]);
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
  const cover = within(screen.getByTestId('hero-book-fallback')).getByRole('img', { hidden: true });
  expect(cover).toHaveAttribute('src', '/images/book-cover-betik.webp');
});

test('a real book without a cover gets the untitled cover, not the one titled Betik', () => {
  show([book('a', 'Rüzgâr', '')]);
  const cover = within(screen.getByTestId('hero-book-fallback')).getByRole('img', { hidden: true });
  expect(cover).toHaveAttribute('src', '/images/book-placeholder.webp');
});

describe('adaptive 3D tiers', () => {
  const original = {
    WebGL: window.WebGLRenderingContext,
    getContext: HTMLCanvasElement.prototype.getContext,
    matchMedia: window.matchMedia,
  };
  const setNavigator = values => Object.entries(values).forEach(([key, value]) =>
    Object.defineProperty(navigator, key, { configurable: true, get: () => value }));
  const device = ({ webgl2 = true, webgl = true, memory, cores = 8, coarse = false, reduced = false, saveData = false } = {}) => {
    window.WebGLRenderingContext = function WebGLRenderingContext() {};
    HTMLCanvasElement.prototype.getContext = jest.fn(type => ((type === 'webgl2' && webgl2) || (type === 'webgl' && webgl) ? {} : null));
    window.matchMedia = jest.fn(query => ({
      matches: (query.includes('coarse') && coarse) || (query.includes('reduce') && reduced),
      addEventListener() {}, removeEventListener() {},
    }));
    setNavigator({ deviceMemory: memory, hardwareConcurrency: cores, connection: { saveData } });
  };

  afterEach(() => {
    window.WebGLRenderingContext = original.WebGL;
    HTMLCanvasElement.prototype.getContext = original.getContext;
    window.matchMedia = original.matchMedia;
    setNavigator({ deviceMemory: undefined, hardwareConcurrency: undefined, connection: undefined });
  });

  test.each([
    ['a capable desktop', {}, 'full'],
    ['WebGL 1 only', { webgl2: false }, 'light'],
    ['under 4 GB memory', { memory: 3 }, 'light'],
    ['four cores', { cores: 4 }, 'light'],
    ['a touch screen', { coarse: true }, 'light'],
    ['under 2 GB memory', { memory: 1 }, 'static'],
    ['reduced motion', { reduced: true }, 'static'],
    ['data saver', { saveData: true }, 'static'],
    ['no WebGL at all', { webgl2: false, webgl: false }, 'static'],
  ])('%s gets the %s tier', (_, settings, tier) => {
    device(settings);
    expect(heroSceneTier()).toBe(tier);
    expect(canRenderWebGL()).toBe(tier !== 'static');
  });

  test('a slow scene steps down to light quality, then to the CSS book', async () => {
    device();
    show([book('a', 'Rüzgâr')]);
    act(() => { jest.advanceTimersByTime(500); });
    const scene = await screen.findByTestId('webgl-scene');
    expect(scene).toHaveAttribute('data-quality', 'full');

    fireEvent.click(scene);
    expect(screen.getByTestId('webgl-scene')).toHaveAttribute('data-quality', 'light');

    fireEvent.click(screen.getByTestId('webgl-scene'));
    expect(screen.queryByTestId('webgl-scene')).not.toBeInTheDocument();
    expect(screen.getByTestId('hero-book-fallback')).toBeInTheDocument();
  });
});
