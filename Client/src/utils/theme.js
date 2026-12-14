// Light / dark theme. The reader chooses "Sistem" (follow the device), "Açık" or "Koyu"; the choice is kept on this device.
// public/index.html runs the same decision before the first paint so a dark reader never sees a light flash.
export const THEME_KEY = 'app_theme';
export const THEME_CHOICES = { system: 'Sistem', light: 'Açık', dark: 'Koyu' };
// Address bar / status bar color per theme, kept equal to --paper in src/index.css.
export const THEME_COLORS = { light: '#f7f3ea', dark: '#17140f' };

export function storedThemeChoice() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return THEME_CHOICES[saved] ? saved : 'system';
  } catch { return 'system'; }
}

export const systemPrefersDark = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches);

export const resolveTheme = (choice, systemDark) => (choice === 'dark' || (choice === 'system' && systemDark) ? 'dark' : 'light');

/** Writes the resolved theme to the page: the data-theme attribute that switches the tokens and the browser chrome color. */
export function applyTheme(resolved) {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', resolved);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[resolved]);
}
