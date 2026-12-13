import React, { useId } from 'react';
import { READING_SIZE_MAX, READING_SIZE_MIN } from '../../../context/ReadingPreferencesContext';
import './ReadingSizeSlider.css';

/** Reading text size slider (14–32 px) with smaller/larger buttons for quick steps. */
export default function ReadingSizeSlider({ value, onChange, label = 'Yazı boyutu', className = '' }) {
  const id = useId();
  const step = delta => onChange(Math.min(READING_SIZE_MAX, Math.max(READING_SIZE_MIN, value + delta)));
  return <div className={`reading-size-slider ${className}`.trim()}>
    <div className="reading-size-slider__head">
      <label htmlFor={id}>{label}</label>
      {/* The slider itself announces the value (aria-valuetext); this is only the visible readout. */}
      <span className="reading-size-slider__value" aria-hidden="true">{value} px</span>
    </div>
    <div className="reading-size-slider__row">
      <button type="button" onClick={() => step(-1)} disabled={value <= READING_SIZE_MIN} aria-label="Yazıyı küçült">A−</button>
      <input id={id} type="range" min={READING_SIZE_MIN} max={READING_SIZE_MAX} step={1} value={value}
        aria-valuetext={`${value} piksel`} onChange={event => onChange(Number(event.target.value))} />
      <button type="button" onClick={() => step(1)} disabled={value >= READING_SIZE_MAX} aria-label="Yazıyı büyüt">A+</button>
    </div>
  </div>;
}
