import React from 'react';
import { FiMoon, FiSun } from 'react-icons/fi';
import { useTheme } from '../../../context/ThemeContext';

/** One-tap light/dark switch for the navbar. It works signed out too: the choice only lives on this device. */
export default function ThemeToggle() {
  const { theme, setThemeChoice } = useTheme();
  const dark = theme === 'dark';
  const label = dark ? 'Açık temaya geç' : 'Koyu temaya geç';
  return (
    <button type="button" className="nav-icon-btn theme-toggle" onClick={() => setThemeChoice(dark ? 'light' : 'dark')}
      aria-label={label} title={label}>
      {dark ? <FiSun aria-hidden="true" /> : <FiMoon aria-hidden="true" />}
    </button>
  );
}
