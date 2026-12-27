import React from 'react';
import { Input } from '../UI/Input';
import { today } from '../../utils/birthDate';
import './Packages.css';

/** The server decides which dates are possible; this only keeps the calendar out of the future. */
export default function BirthDateField({ value, onChange, name = 'birthDate', label = 'Doğum tarihin', hint = 'Yalnızca sen görürsün. Profilinde yer almaz.', ...props }) {
  return <div>
    <Input label={label} name={name} type="date" value={value} onChange={onChange} min="1900-01-01" max={today()} autoComplete="bday" aria-describedby={hint ? `${name}-hint` : undefined} required {...props} />
    {hint && <p id={`${name}-hint`} className="package-hint">{hint}</p>}
  </div>;
}
