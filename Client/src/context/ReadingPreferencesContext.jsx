import React, { createContext, useContext, useEffect, useState } from 'react';

// Reading text size in pixels, chosen with a slider. The earlier small/medium/large choice is carried over.
export const READING_SIZE_MIN = 14;
export const READING_SIZE_MAX = 32;
export const READING_SIZE_DEFAULT = 18;
const LEGACY_SIZES = { sm: 16, md: 18, lg: 20 };
// Okuyucudaki bölüm metninin fontu: kitap serif (varsayılan) ya da daktilo.
export const READING_FONTS = { book: 'Kitap (serif)', typewriter: 'Daktilo' };
// Outside the provider (isolated tests, embedded views) the defaults apply and nothing is stored.
const ReadingPreferencesContext = createContext({
  fontSize: READING_SIZE_DEFAULT, saveFontSize: () => {}, readingFont: 'book', saveReadingFont: () => {},
});

/** A size in range, or null. Accepts numbers, numeric strings and the old sm/md/lg keys. */
export function readingSize(value) {
  if (LEGACY_SIZES[value]) return LEGACY_SIZES[value];
  const size = typeof value === 'number' ? value : /^\d+$/.test(String(value ?? '')) ? Number(value) : NaN;
  return Number.isInteger(size) && size >= READING_SIZE_MIN && size <= READING_SIZE_MAX ? size : null;
}

const readStored = (key, allowed, fallback) => {
  try {
    const saved = localStorage.getItem(key);
    return allowed[saved] ? saved : fallback;
  } catch { return fallback; }
};
const readStoredSize = () => {
  try { return readingSize(localStorage.getItem('app_font_size')) ?? READING_SIZE_DEFAULT; } catch { return READING_SIZE_DEFAULT; }
};

export function ReadingPreferencesProvider({ children }) {
  const [fontSize, setFontSize] = useState(readStoredSize);
  const [readingFont, setReadingFont] = useState(() => readStored('app_reading_font', READING_FONTS, 'book'));
  useEffect(() => {
    document.documentElement.style.setProperty('--reading-font-size', `${fontSize}px`);
    document.documentElement.setAttribute('data-theme', 'light');
    document.documentElement.lang = 'tr';
  }, [fontSize]);
  useEffect(() => {
    document.documentElement.setAttribute('data-reading-font', readingFont);
  }, [readingFont]);
  const saveFontSize = value => {
    const size = readingSize(value);
    if (!size) return;
    setFontSize(size);
    localStorage.setItem('app_font_size', String(size));
  };
  const saveReadingFont = font => {
    if (!READING_FONTS[font]) return;
    localStorage.setItem('app_reading_font', font);
    setReadingFont(font);
  };
  return <ReadingPreferencesContext.Provider value={{ fontSize, saveFontSize, readingFont, saveReadingFont }}>
    {children}
  </ReadingPreferencesContext.Provider>;
}

export const useReadingPreferences = () => useContext(ReadingPreferencesContext);
