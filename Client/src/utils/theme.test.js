import fs from 'node:fs';
import path from 'node:path';
import { THEME_COLORS, THEME_KEY, applyTheme, resolveTheme, storedThemeChoice } from './theme';

const css = fs.readFileSync(path.resolve(__dirname, '../index.css'), 'utf8');
const block = selector => css.slice(css.indexOf(selector)).match(/\{([\s\S]*?)\n\}/)[1];
const tokens = body => Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{6})\b/g)].map(([, name, value]) => [name, value]));
const light = tokens(block(':root {'));
const dark = { ...light, ...tokens(block(':root[data-theme="dark"] {')) };

const channel = value => { const c = value / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const luminance = hex => { const [r, g, b] = [1, 3, 5].map(i => channel(parseInt(hex.slice(i, i + 2), 16))); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

describe('dark palette contrast (WCAG AA, 4.5:1 for text)', () => {
  const surfaces = ['--paper', '--paper-raised', '--paper-deep'];
  test.each(surfaces.flatMap(surface => ['--ink', '--ink-soft', '--ink-muted'].map(text => [text, surface])))('%s on %s', (text, surface) => {
    expect(contrast(dark[text], dark[surface])).toBeGreaterThanOrEqual(4.5);
  });
  test.each(['--success', '--warning', '--danger', '--info'].flatMap(status => ['--paper', '--paper-raised'].map(surface => [status, surface])))('%s on %s', (status, surface) => {
    expect(contrast(dark[status], dark[surface])).toBeGreaterThanOrEqual(4.5);
  });
  test('text on the vermilion accent stays dark and readable', () => {
    expect(contrast(dark['--accent-contrast'], dark['--accent-base'])).toBeGreaterThanOrEqual(4.5);
  });
  test('the accent itself reads on the dark page', () => {
    expect(contrast(dark['--accent-base'], dark['--paper'])).toBeGreaterThanOrEqual(3);
  });
  test('the dark page is dark and the light page is unchanged', () => {
    expect(luminance(dark['--paper'])).toBeLessThan(0.02);
    expect(light['--paper']).toBe('#f7f3ea');
    expect(contrast(light['--ink'], light['--paper'])).toBeGreaterThanOrEqual(12);
  });
  test('the browser chrome color matches the page color in both themes', () => {
    expect(THEME_COLORS).toEqual({ light: light['--paper'], dark: dark['--paper'] });
    expect(fs.readFileSync(path.resolve(__dirname, '../../public/index.html'), 'utf8')).toContain(`'${THEME_COLORS.dark}' : '${THEME_COLORS.light}'`);
  });
});

describe('theme choice', () => {
  beforeEach(() => { localStorage.clear(); document.head.innerHTML = '<meta name="theme-color" content="#f7f3ea">'; });

  test('system follows the device; light and dark ignore it', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('light', true)).toBe('light');
  });

  test('an unknown or missing saved choice means system', () => {
    expect(storedThemeChoice()).toBe('system');
    localStorage.setItem(THEME_KEY, 'neon');
    expect(storedThemeChoice()).toBe('system');
    localStorage.setItem(THEME_KEY, 'dark');
    expect(storedThemeChoice()).toBe('dark');
  });

  test('applying a theme sets the attribute and the browser bar color', () => {
    applyTheme('dark');
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute('content', THEME_COLORS.dark);
    applyTheme('light');
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
  });
});

describe('reader backgrounds of the Reader package (WCAG AA)', () => {
  const looks = { sepia: light, gray: light, night: dark };
  test.each(Object.keys(looks).flatMap(name => ['--paper', '--paper-raised', '--paper-deep'].flatMap(surface => ['--ink', '--ink-soft', '--ink-muted', '--danger', '--success'].map(text => [name, text, surface]))))('%s: %s on %s', (name, text, surface) => {
    const look = { ...looks[name], ...tokens(block(`[data-reader-background="${name}"] {`)) };
    expect(contrast(look[text], look[surface])).toBeGreaterThanOrEqual(4.5);
  });
});
