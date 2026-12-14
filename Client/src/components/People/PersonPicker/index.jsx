import React, { useEffect, useId, useRef, useState } from 'react';
import { useQuery } from '@apollo/client';
import { SEARCH_FOLLOWED_PEOPLE } from '../../../graphql/userBlock';
import './PersonPicker.css';

export const MAX_PICKED = 10;
const label = person => person.fullName || person.username;

/**
 * Choose up to ten of the people you follow. Used wherever something is shared with a few chosen people
 * (underlines for friends, private paragraph comments). `value` is a list of { id, username, fullName }.
 */
export default function PersonPicker({ value, onChange, max = MAX_PICKED, label: fieldLabel = 'Kimlerle paylaşılsın?', disabled = false }) {
  const inputId = useId();
  const listId = useId();
  const root = useRef(null);
  const input = useRef(null);
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const full = value.length >= max;

  useEffect(() => { const timer = setTimeout(() => setSearch(text.trim()), 250); return () => clearTimeout(timer); }, [text]);
  useEffect(() => {
    if (!open) return undefined;
    const outside = event => { if (!root.current?.contains(event.target)) setOpen(false); };
    document.addEventListener('mousedown', outside);
    return () => document.removeEventListener('mousedown', outside);
  }, [open]);

  const { data, loading, error } = useQuery(SEARCH_FOLLOWED_PEOPLE, { variables: { search, limit: 10 }, skip: !open || disabled, fetchPolicy: 'cache-and-network' });
  const chosen = new Set(value.map(person => person.id));
  const options = (data?.searchFollowedPeople || []).filter(person => !chosen.has(person.id));
  useEffect(() => { setActive(0); }, [search, options.length]);

  const add = person => {
    if (full || chosen.has(person.id)) return;
    onChange([...value, { id: person.id, username: person.username, fullName: person.fullName }]);
    setText(''); setSearch('');
    if (value.length + 1 >= max) setOpen(false);
    input.current?.focus();
  };
  const remove = id => { onChange(value.filter(person => person.id !== id)); input.current?.focus(); };
  const keydown = event => {
    if (event.key === 'ArrowDown') { event.preventDefault(); setOpen(true); setActive(index => Math.min(index + 1, Math.max(options.length - 1, 0))); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setActive(index => Math.max(index - 1, 0)); }
    else if (event.key === 'Enter' && open && options[active]) { event.preventDefault(); add(options[active]); }
    else if (event.key === 'Escape' && open) { event.stopPropagation(); setOpen(false); }
    else if (event.key === 'Backspace' && !text && value.length) remove(value[value.length - 1].id);
  };

  return <div className="person-picker" ref={root}>
    <label htmlFor={inputId} className="person-picker__label">{fieldLabel} <span className="person-picker__count">{value.length} / {max}</span></label>
    {value.length > 0 && <ul className="person-picker__chosen" aria-label="Seçilen kişiler">
      {value.map(person => <li key={person.id}>
        <button type="button" className="person-picker__chip" disabled={disabled} aria-label={`${label(person)} kişisini kaldır`} onClick={() => remove(person.id)}>
          {label(person)} <span aria-hidden="true">×</span>
        </button>
      </li>)}
    </ul>}
    <input ref={input} id={inputId} type="search" role="combobox" autoComplete="off" maxLength={50} className="person-picker__input"
      placeholder={full ? 'En fazla kişiye ulaştın' : 'Takip ettiğin birini ara'} value={text} disabled={disabled || full}
      aria-expanded={open} aria-controls={listId} aria-autocomplete="list" aria-activedescendant={open && options[active] ? `${listId}-${options[active].id}` : undefined}
      onChange={event => { setText(event.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={keydown} />
    {full && <p className="person-picker__hint" role="status">En fazla {max} kişi seçebilirsin. Yeni birini eklemek için önce birini kaldır.</p>}
    {open && !full && <ul id={listId} role="listbox" aria-label="Takip ettiğin kişiler" className="person-picker__options">
      {options.map((person, index) => <li key={person.id} id={`${listId}-${person.id}`} role="option" aria-selected={index === active}
        className={`person-picker__option${index === active ? ' is-active' : ''}`} onMouseDown={event => event.preventDefault()} onClick={() => add(person)}>
        <span>{label(person)}</span><small>@{person.username}</small>
      </li>)}
      {loading && !data && <li className="person-picker__status" role="presentation">Aranıyor…</li>}
      {error && <li className="person-picker__status" role="presentation">Kişiler yüklenemedi.</li>}
      {data && options.length === 0 && <li className="person-picker__status" role="presentation">{search ? 'Takip ettiklerin arasında eşleşen kimse yok.' : value.length ? 'Seçilebilecek başka kişi yok.' : 'Henüz kimseyi takip etmiyorsun.'}</li>}
    </ul>}
  </div>;
}
