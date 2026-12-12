import React, { useRef } from 'react';
import './StarRating.css';

export const formatRating = value => Number(value).toLocaleString('tr-TR', { maximumFractionDigits: 1 });
const STARS = [1, 2, 3, 4, 5];
const STEPS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];

const fill = (value, star) => `${Math.min(1, Math.max(0, value - (star - 1))) * 100}%`;
const Glyphs = ({ value }) => STARS.map(star => <span key={star} className="star-rating__star" aria-hidden="true">
  <span className="star-rating__empty">★</span>
  <span className="star-rating__fill" style={{ width: fill(value, star) }}>★</span>
</span>);

/** Read-only stars; half values fill half a star. */
export function StarDisplay({ value, className = '' }) {
  return <span className={`star-rating star-rating--display ${className}`.trim()} role="img" aria-label={`${formatRating(value)} / 5 puan`}><Glyphs value={value} /></span>;
}

/**
 * Pick a rating in half-star steps. Every half is its own radio button (arrow keys move by half a star),
 * so it works with a pointer, a keyboard and a screen reader.
 */
export default function StarRating({ value = 0, onChange, label = 'Puanınız', disabled = false, inputRef }) {
  const group = useRef(null);
  const current = Number(value) || 0;
  const focusStep = step => group.current?.querySelector(`[data-step="${step}"]`)?.focus();
  const keydown = event => {
    const move = { ArrowRight: 0.5, ArrowUp: 0.5, ArrowLeft: -0.5, ArrowDown: -0.5 }[event.key];
    if (move === undefined || disabled) return;
    event.preventDefault();
    const next = Math.min(5, Math.max(0.5, (current || (move > 0 ? 0 : 5.5)) + move));
    onChange(next);
    requestAnimationFrame(() => focusStep(next));
  };
  return <div className="star-rating star-rating--input" role="radiogroup" aria-label={label} ref={group} onKeyDown={keydown}>
    <Glyphs value={current} />
    <span className="star-rating__hits">
      {STEPS.map(step => <button key={step} type="button" role="radio" data-step={step} aria-checked={current === step} aria-label={`${formatRating(step)} yıldız`}
        tabIndex={current === step || (!current && step === 0.5) ? 0 : -1} disabled={disabled} className="star-rating__hit"
        ref={step === (current || 0.5) ? inputRef : undefined} onClick={() => onChange(step)} />)}
    </span>
    <span className="star-rating__value" aria-hidden="true">{current ? `${formatRating(current)} / 5` : 'Puan seçin'}</span>
  </div>;
}
