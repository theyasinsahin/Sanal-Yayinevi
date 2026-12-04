import React, { createContext, useContext, useEffect, useState } from 'react';

export const READING_SIZES = { sm: 16, md: 18, lg: 20 };
// Okuyucudaki bölüm metninin fontu: kitap serif (varsayılan) ya da daktilo.
export const READING_FONTS = { book: 'Kitap (serif)', typewriter: 'Daktilo' };
const ReadingPreferencesContext = createContext();

const readStored = (key, allowed, fallback) => {
  try {
    const saved = localStorage.getItem(key);
    return allowed[saved] ? saved : fallback;
  } catch { return fallback; }
};

export function ReadingPreferencesProvider({ children }) {
  const [fontSize, setFontSize] = useState(() => readStored('app_font_size', READING_SIZES, 'md'));
  const [readingFont, setReadingFont] = useState(() => readStored('app_reading_font', READING_FONTS, 'book'));
  useEffect(() => {
    document.documentElement.style.setProperty('--reading-font-size', `${READING_SIZES[fontSize]}px`);
    document.documentElement.setAttribute('data-theme', 'light');
    document.documentElement.lang = 'tr';
  }, [fontSize]);
  useEffect(() => {
    document.documentElement.setAttribute('data-reading-font', readingFont);
  }, [readingFont]);
  const saveFontSize = size => {
    if (!READING_SIZES[size]) return;
    localStorage.setItem('app_font_size', size);
    setFontSize(size);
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
