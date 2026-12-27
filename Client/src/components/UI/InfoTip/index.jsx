import React, { useId } from 'react';
import { InfoOutlined } from '@mui/icons-material';
import './InfoTip.css';

/** A small info mark; its text shows on hover, on keyboard focus and on a tap. */
export default function InfoTip({ label, children, className = '' }) {
  const id = useId();
  return <span className={`info-tip ${className}`.trim()}>
    <button type="button" className="info-tip__mark" aria-label={label} aria-describedby={id}
      onClick={event => event.currentTarget.focus()} onKeyDown={event => { if (event.key === 'Escape') event.currentTarget.blur(); }}>
      <InfoOutlined fontSize="small" aria-hidden="true" />
    </button>
    <span role="tooltip" id={id} className="info-tip__text">{children}</span>
  </span>;
}
