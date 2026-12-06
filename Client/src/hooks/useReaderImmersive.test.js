/* eslint-disable testing-library/no-node-access -- the hook works on document-level DOM (html class, viewport meta), which is what these tests assert */
import { act, renderHook } from '@testing-library/react';
import { READER_IMMERSIVE_KEY, useReaderImmersive } from './useReaderImmersive';

let width;
const setPhone = isPhone => {
  width = isPhone ? 390 : 1280;
  window.matchMedia = query => ({
    matches: query === '(max-width: 640px)' ? width <= 640 : false,
    addEventListener: () => {}, removeEventListener: () => {},
  });
};
const down = (handlers, point = { clientX: 100, clientY: 200 }, time = 0) => handlers.onPointerDown({ isPrimary: true, ...point, timeStamp: time });
const up = (handlers, { point = { clientX: 102, clientY: 201 }, time = 120, target = document.body } = {}) => handlers.onPointerUp({ button: 0, ...point, timeStamp: time, target });

beforeEach(() => {
  localStorage.clear();
  document.documentElement.className = '';
  document.head.insertAdjacentHTML('beforeend', '<meta name="viewport" content="width=device-width, initial-scale=1" />');
  setPhone(true);
});
afterEach(() => {
  delete window.matchMedia;
  delete document.documentElement.requestFullscreen;
  document.querySelectorAll('meta[name="viewport"]').forEach(meta => meta.remove());
});

test('is only available at phone width and never active on larger screens', () => {
  setPhone(false);
  localStorage.setItem(READER_IMMERSIVE_KEY, '1');
  const { result } = renderHook(() => useReaderImmersive());
  expect(result.current).toMatchObject({ available: false, active: false });
  expect(document.documentElement).not.toHaveClass('reader-immersive');
});

test('enter and exit toggle the page class, widen the viewport for safe areas and remember the choice', () => {
  const { result, unmount } = renderHook(() => useReaderImmersive());
  expect(result.current).toMatchObject({ available: true, active: false });
  act(() => result.current.enter());
  expect(result.current.active).toBe(true);
  expect(document.documentElement).toHaveClass('reader-immersive');
  expect(document.querySelector('meta[name="viewport"]').getAttribute('content')).toContain('viewport-fit=cover');
  expect(localStorage.getItem(READER_IMMERSIVE_KEY)).toBe('1');
  act(() => result.current.exit());
  expect(result.current.active).toBe(false);
  expect(document.documentElement).not.toHaveClass('reader-immersive');
  expect(document.querySelector('meta[name="viewport"]').getAttribute('content')).toBe('width=device-width, initial-scale=1');
  expect(localStorage.getItem(READER_IMMERSIVE_KEY)).toBe('0');
  act(() => result.current.enter());
  unmount();
  expect(document.documentElement).not.toHaveClass('reader-immersive');
});

test('the last choice is restored on the next visit', () => {
  localStorage.setItem(READER_IMMERSIVE_KEY, '1');
  const { result } = renderHook(() => useReaderImmersive());
  expect(result.current.active).toBe(true);
  expect(document.documentElement).toHaveClass('reader-immersive');
});

test('Escape leaves the mode unless a dialog owns the key', () => {
  localStorage.setItem(READER_IMMERSIVE_KEY, '1');
  const { result, rerender } = renderHook(({ escapeEnabled }) => useReaderImmersive({ escapeEnabled }), { initialProps: { escapeEnabled: false } });
  act(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
  expect(result.current.active).toBe(true);
  rerender({ escapeEnabled: true });
  act(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
  expect(result.current.active).toBe(false);
});

describe('tapping the text toggles the toolbar', () => {
  const setup = () => {
    localStorage.setItem(READER_IMMERSIVE_KEY, '1');
    return renderHook(() => useReaderImmersive());
  };

  test('a short, still tap shows and hides it', () => {
    const { result } = setup();
    act(() => { down(result.current.tapHandlers); up(result.current.tapHandlers); });
    expect(result.current.chromeVisible).toBe(true);
    act(() => { down(result.current.tapHandlers); up(result.current.tapHandlers); });
    expect(result.current.chromeVisible).toBe(false);
  });

  test.each([
    ['a scroll drag', { point: { clientX: 100, clientY: 260 } }],
    ['a long press', { time: 900 }],
  ])('%s does not', (_name, options) => {
    const { result } = setup();
    act(() => { down(result.current.tapHandlers); up(result.current.tapHandlers, options); });
    expect(result.current.chromeVisible).toBe(false);
  });

  test('a cancelled pointer (browser took it for scrolling) does not', () => {
    const { result } = setup();
    act(() => { down(result.current.tapHandlers); result.current.tapHandlers.onPointerCancel(); up(result.current.tapHandlers); });
    expect(result.current.chromeVisible).toBe(false);
  });

  test('buttons, links and dialogs keep their own taps', () => {
    const { result } = setup();
    const button = document.createElement('button');
    const dialogChild = document.createElement('p');
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.append(dialogChild);
    document.body.append(button, dialog);
    act(() => { down(result.current.tapHandlers); up(result.current.tapHandlers, { target: button }); });
    act(() => { down(result.current.tapHandlers); up(result.current.tapHandlers, { target: dialogChild }); });
    expect(result.current.chromeVisible).toBe(false);
    button.remove(); dialog.remove();
  });

  test('selecting text does not toggle it', () => {
    const { result } = setup();
    const selection = jest.spyOn(window, 'getSelection').mockReturnValue({ toString: () => 'seçili metin' });
    act(() => { down(result.current.tapHandlers); up(result.current.tapHandlers); });
    expect(result.current.chromeVisible).toBe(false);
    selection.mockRestore();
  });

  test('does nothing when the mode is off', () => {
    const { result } = renderHook(() => useReaderImmersive());
    act(() => { down(result.current.tapHandlers); up(result.current.tapHandlers); });
    expect(result.current.chromeVisible).toBe(false);
  });
});

test('real fullscreen is requested when supported, and leaving it by system gesture ends the mode', async () => {
  let fullscreen = null;
  document.documentElement.requestFullscreen = jest.fn(() => { fullscreen = document.documentElement; return Promise.resolve(); });
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => fullscreen });
  const { result } = renderHook(() => useReaderImmersive());
  await act(async () => { result.current.enter(); });
  expect(document.documentElement.requestFullscreen).toHaveBeenCalledWith({ navigationUI: 'hide' });
  act(() => { fullscreen = null; document.dispatchEvent(new Event('fullscreenchange')); });
  expect(result.current.active).toBe(false);
  expect(localStorage.getItem(READER_IMMERSIVE_KEY)).toBe('0');
  delete document.fullscreenElement;
});

test('browsers without the Fullscreen API (iPhone Safari) still hide the app chrome', () => {
  const { result } = renderHook(() => useReaderImmersive());
  act(() => result.current.enter());
  expect(result.current.active).toBe(true);
  expect(document.documentElement).toHaveClass('reader-immersive');
});
