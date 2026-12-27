import React, { useEffect, useId, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { READER_APPEARANCE, UPDATE_READER_APPEARANCE } from '../../graphql/readerPackage';
import { useTheme } from '../../context/ThemeContext';
import EntitlementCard from '../Packages/EntitlementCard';
import useAction from '../Sessions/Host/useAction';
import Feedback from '../UI/Feedback';
import './ReaderPackage.css';

export const APPEARANCE = {
  background: { label: 'Arka plan', options: { PAPER: 'Kâğıt', SEPIA: 'Sepya', GRAY: 'Gri', NIGHT: 'Gece' } },
  font: { label: 'Yazı tipi', options: { LITERATA: 'Literata', COURIER: 'Courier Prime', BASKERVILLE: 'Libre Baskerville', INTER: 'Inter' } },
  spacing: { label: 'Satır aralığı', options: { TIGHT: 'Sık', NORMAL: 'Normal', WIDE: 'Geniş' } },
  width: { label: 'Metin genişliği', options: { NARROW: 'Dar', NORMAL: 'Normal', WIDE: 'Geniş' } },
};
const NORMAL = { background: 'PAPER', font: 'LITERATA', spacing: 'NORMAL', width: 'NORMAL' };
const strip = ({ background, font, spacing, width }) => ({ background, font, spacing, width });
// The paper background follows the free light or dark theme; the others bring their own.
const THEMES = { SEPIA: 'light', GRAY: 'light', NIGHT: 'dark' };

/** Puts the chosen look on the page while the reader is open and takes it away again. */
function useApplied(look) {
  const { setThemeOverride } = useTheme();
  const { background, font, spacing, width } = look || {};
  useEffect(() => {
    const root = document.documentElement;
    const values = { background, font, spacing, width };
    for (const [key, value] of Object.entries(values)) if (value) root.setAttribute(`data-reader-${key}`, value.toLowerCase());
    return () => Object.keys(values).forEach(key => root.removeAttribute(`data-reader-${key}`));
  }, [background, font, spacing, width]);
  useEffect(() => { setThemeOverride?.(THEMES[background] || null); return () => setThemeOverride?.(null); }, [background, setThemeOverride]);
}

/** The Reader package's look of the book page. Text size and the dark theme stay free and are chosen above it. */
export default function ReaderAppearance() {
  const id = useId();
  const { data } = useQuery(READER_APPEARANCE);
  const [save] = useMutation(UPDATE_READER_APPEARANCE);
  const { run, failure, locked } = useAction();
  const [draft, setDraft] = useState(null);
  const saved = data?.me?.readerAppearance;
  const look = draft || (saved ? strip(saved) : null);
  useApplied(locked ? null : look);
  if (!data?.me) return null;
  const change = async (key, value) => {
    const previous = look, next = { ...(look || NORMAL), [key]: value };
    setDraft(next);
    if (!await run(() => save({ variables: { appearance: next } }))) setDraft(previous);
  };
  return <details className="reader-look"><summary>Okuma görünümü</summary>
    {locked || !data.me.entitlements.includes('READER_THEMES') ? <EntitlementCard entitlement="READER_THEMES"><p>Koyu tema ve yazı boyutu herkese açık.</p></EntitlementCard> : <>
      {Object.entries(APPEARANCE).map(([key, { label, options }]) => <fieldset key={key}><legend>{label}</legend>
        <div className="reader-look__options">{Object.entries(options).map(([value, name]) => <label key={value}>
          <input type="radio" name={`${id}-${key}`} checked={(look || NORMAL)[key] === value} onChange={() => change(key, value)} /><span>{name}</span></label>)}</div></fieldset>)}
      {THEMES[look?.background] && <p className="reader-note">Bu arka planda açık ya da koyu tema seçimin kitap dışındaki sayfalarda geçerli olur.</p>}
      <Feedback error={failure} /></>}
  </details>;
}
