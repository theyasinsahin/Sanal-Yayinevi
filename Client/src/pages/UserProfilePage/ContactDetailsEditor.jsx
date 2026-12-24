import React, { useEffect, useRef } from 'react';
import { FaPlus, FaXmark } from 'react-icons/fa6';
import { ACCOUNT_KINDS, CONTACT_KINDS, VISIBILITIES, newContact } from '../../utils/contactDetails';

function ContactRow({ entry, onChange, onRemove, inputRef }) {
  const { label, Icon, placeholder } = CONTACT_KINDS[entry.kind];
  const { Icon: AudienceIcon } = VISIBILITIES[entry.visibility];
  const id = `contact-${entry.kind.toLowerCase()}`;
  const phone = entry.kind === 'PHONE';
  return <div className="contact-row" role="group" aria-label={label}>
    <div className="contact-row-head">
      <label htmlFor={id}><Icon aria-hidden="true" />{label}</label>
      {onRemove && <button type="button" className="contact-row-remove" onClick={onRemove} aria-label={`${label} hesabını kaldır`}><FaXmark aria-hidden="true" /></button>}
    </div>
    <input id={id} ref={inputRef} className="form-input contact-row-input" type={phone ? 'tel' : 'text'} autoComplete={phone ? 'tel' : 'off'} autoCapitalize="none" spellCheck={false}
      maxLength={300} value={entry.value} placeholder={placeholder} onChange={event => onChange({ ...entry, value: event.target.value })} />
    <div className="contact-row-audience">
      <AudienceIcon aria-hidden="true" />
      <select value={entry.visibility} aria-label={`${label} bilgisini kim görsün?`} onChange={event => onChange({ ...entry, visibility: event.target.value })}>
        {Object.entries(VISIBILITIES).map(([value, option]) => <option key={value} value={value}>{option.label}</option>)}
      </select>
    </div>
  </div>;
}

/** Profili düzenle içindeki isteğe bağlı telefon ve sosyal hesaplar; her satırın gizliliği ayrı seçilir. */
export default function ContactDetailsEditor({ value, onChange }) {
  const added = useRef(null);
  const addedInput = useRef(null);
  useEffect(() => {
    if (added.current) { added.current = null; addedInput.current?.focus(); }
  }, [value]);

  const available = ACCOUNT_KINDS.filter(kind => !value.some(entry => entry.kind === kind));
  const add = kind => { added.current = kind; onChange([...value, newContact(kind)]); };
  const last = value[value.length - 1];

  return <fieldset className="contact-editor">
    <legend>İletişim ve sosyal medya</legend>
    <p className="contact-editor-hint">Hepsi isteğe bağlı. Her bilgiyi kimin göreceğini ayrı ayrı seçebilirsin. Kapalı bilgileri diğer kullanıcılar görmez; yalnızca sen ve Betik yönetimi görebilir.</p>
    {value.map(entry => <ContactRow key={entry.kind} entry={entry} inputRef={entry === last ? addedInput : undefined}
      onChange={next => onChange(value.map(item => (item.kind === entry.kind ? next : item)))}
      onRemove={entry.kind === 'PHONE' ? undefined : () => onChange(value.filter(item => item.kind !== entry.kind))} />)}
    {available.length > 0 && <div className="contact-add" role="group" aria-label="Hesap ekle">
      <span className="contact-add-title"><FaPlus aria-hidden="true" />Hesap ekle</span>
      <div className="contact-add-options">
        {available.map(kind => {
          const { label, Icon } = CONTACT_KINDS[kind];
          return <button key={kind} type="button" onClick={() => add(kind)} aria-label={`${label} ekle`}><Icon aria-hidden="true" />{label}</button>;
        })}
      </div>
    </div>}
  </fieldset>;
}
