import React, { useEffect, useId, useRef, useState } from 'react';
import './Classification.css';

const GROUPS = [['FICTION', 'Kurgu ve Hikâyeler'], ['KNOWLEDGE', 'Bilgi ve Düşünce']];

/**
 * Genre and topic choice as a drop-down: a button opens a searchable panel with the two groups,
 * and what is chosen stays visible as removable chips so the long list never has to stay open.
 */
export default function GenrePreferenceChoices({ genres, selected, onChange, valueKey = 'id', disabled = false }) {
  const id = useId();
  const panelId = useId();
  const root = useRef(null);
  const button = useRef(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const term = search.toLocaleLowerCase('tr-TR').trim();
  const chosen = selected.map(key => genres.find(genre => genre[valueKey] === key)).filter(Boolean);
  const toggle = key => onChange(selected.includes(key) ? selected.filter(item => item !== key) : [...selected, key]);

  useEffect(() => {
    if (!open) return undefined;
    const outside = event => { if (!root.current?.contains(event.target)) setOpen(false); };
    const escape = event => { if (event.key === 'Escape') { setOpen(false); button.current?.focus(); } };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);

  return <div className="classification-fields genre-picker" ref={root}>
    <button ref={button} type="button" className="genre-picker__toggle" aria-expanded={open} aria-controls={panelId} disabled={disabled} onClick={() => setOpen(value => !value)}>
      <span>Tür ve konu seç</span>
      <span className="genre-picker__summary">{selected.length ? `${selected.length} seçili` : 'Seçim yapılmadı'}</span>
    </button>
    {chosen.length > 0 && <ul className="genre-picker__chips" aria-label="Seçilen türler">
      {chosen.map(genre => <li key={genre.id}>
        <button type="button" className="genre-picker__chip" disabled={disabled} aria-label={`${genre.name} türünü kaldır`} onClick={() => toggle(genre[valueKey])}>{genre.name} <span aria-hidden="true">×</span></button>
      </li>)}
    </ul>}
    {open && <div id={panelId} className="genre-picker__panel" role="group" aria-label="Tür ve konular">
      <label className="classification-select" htmlFor={id}>Tür ve konu ara<input id={id} type="search" value={search} onChange={event => setSearch(event.target.value)} disabled={disabled} /></label>
      {GROUPS.map(([group, title]) => {
        const items = genres.filter(genre => genre.group === group && genre.name.toLocaleLowerCase('tr-TR').includes(term));
        return <fieldset key={group} className="classification-group"><legend>{title}</legend><div className="classification-options classification-options--scroll">
          {items.length === 0 && <p className="genre-picker__empty">Eşleşen tür yok.</p>}
          {items.map(genre => {
            const key = genre[valueKey];
            return <label key={genre.id}><input type="checkbox" checked={selected.includes(key)} disabled={disabled} onChange={() => toggle(key)} />{genre.name}</label>;
          })}
        </div></fieldset>;
      })}
    </div>}
  </div>;
}
