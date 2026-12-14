import React, { useId } from 'react';
import { THEME_CHOICES } from '../../../utils/theme';
import { useTheme } from '../../../context/ThemeContext';
import './ThemeSwitch.css';

/** Sistem / Açık / Koyu. Applies at once, so the reader sees the result while choosing. */
export default function ThemeSwitch({ className = '', label = 'Tema' }) {
  const { choice, setThemeChoice } = useTheme();
  const name = useId();
  return <div className={`theme-switch ${className}`.trim()} role="radiogroup" aria-label={label}>
    {Object.entries(THEME_CHOICES).map(([value, text]) => (
      <label key={value} className={`theme-switch__option${choice === value ? ' is-active' : ''}`}>
        <input type="radio" name={name} value={value} checked={choice === value} onChange={() => setThemeChoice(value)} />
        <span>{text}</span>
      </label>
    ))}
  </div>;
}
