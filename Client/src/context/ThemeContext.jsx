import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { THEME_CHOICES, THEME_KEY, applyTheme, resolveTheme, storedThemeChoice, systemPrefersDark } from '../utils/theme';

// Outside the provider (isolated tests, embedded views) the page stays light and nothing is stored.
const ThemeContext = createContext({ choice: 'system', theme: 'light', setThemeChoice: () => {}, setThemeOverride: () => {} });

export function ThemeProvider({ children }) {
  const [choice, setChoice] = useState(storedThemeChoice);
  const [systemDark, setSystemDark] = useState(systemPrefersDark);
  // A page may bring its own light or dark look while it is open (the reader's backgrounds); the choice stays as it is.
  const [override, setThemeOverride] = useState(null);
  const theme = override || resolveTheme(choice, systemDark);

  useEffect(() => { applyTheme(theme); }, [theme]);

  // "Sistem" follows the device while the page is open (e.g. the evening switch to dark).
  useEffect(() => {
    const query = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!query) return undefined;
    const update = event => setSystemDark(event.matches);
    query.addEventListener?.('change', update);
    return () => query.removeEventListener?.('change', update);
  }, []);

  // Another tab changed the choice.
  useEffect(() => {
    const sync = event => { if (event.key === THEME_KEY) setChoice(storedThemeChoice()); };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  const setThemeChoice = useCallback(next => {
    if (!THEME_CHOICES[next]) return;
    setChoice(next);
    try { localStorage.setItem(THEME_KEY, next); } catch { /* The choice still applies until the page closes. */ }
  }, []);

  const value = useMemo(() => ({ choice, theme, setThemeChoice, setThemeOverride }), [choice, theme, setThemeChoice]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
