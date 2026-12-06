import React, { useState } from 'react';
import { Button } from '../../UI/Button';
import { READING_FONTS, READING_SIZES, useReadingPreferences } from '../../../context/ReadingPreferencesContext';

const PREVIEW_FONTS = { book: 'var(--font-book)', typewriter: 'var(--font-body)' };

export default function AppearanceSettings({ showToast }) {
  const { fontSize, saveFontSize, readingFont, saveReadingFont } = useReadingPreferences();
  const [selected, setSelected] = useState(fontSize);
  const [selectedFont, setSelectedFont] = useState(readingFont);
  const [error, setError] = useState('');
  const changed = selected !== fontSize || selectedFont !== readingFont;
  const save = () => {
    try {
      saveFontSize(selected);
      saveReadingFont(selectedFont);
      setError('');
      showToast('Okuma tercihleri kaydedildi.', 'success');
    } catch {
      setError('Bu cihazda tercih kaydedilemedi. Tarayıcı depolama iznini kontrol edin.');
    }
  };
  return <div className="settings-section">
    <div className="settings-section-header">
      <h2 className="settings-section-title">Görünüm</h2>
      <p className="settings-section-desc">Okuma yazı boyutunu ve fontunu bu cihaz için ayarlayın.</p>
    </div>
    <fieldset className="settings-group">
      <legend className="settings-group-label">Okuma Yazı Boyutu</legend>
      <div className="settings-radio-group horizontal">
        {Object.entries({ sm: 'Küçük', md: 'Orta', lg: 'Büyük' }).map(([value, label]) =>
          <label key={value} className={`settings-radio-option${selected === value ? ' selected' : ''}`}>
            <input type="radio" name="fontSize" value={value} checked={selected === value}
              onChange={() => setSelected(value)} />
            <span>{label}</span>
          </label>)}
      </div>
      <p className="settings-field-hint">Kitap okuma ekranında ve profil açıklamalarında uygulanır.</p>
    </fieldset>
    <fieldset className="settings-group">
      <legend className="settings-group-label">Okuma Fontu</legend>
      <div className="settings-radio-group horizontal">
        {Object.entries(READING_FONTS).map(([value, label]) =>
          <label key={value} className={`settings-radio-option${selectedFont === value ? ' selected' : ''}`}>
            <input type="radio" name="readingFont" value={value} checked={selectedFont === value}
              onChange={() => setSelectedFont(value)} />
            <span>{label}</span>
          </label>)}
      </div>
      <p className="settings-field-hint">Bölüm metninde uygulanır. Uzun okumalar için kitap serifi önerilir.</p>
    </fieldset>
    <p style={{ fontSize: READING_SIZES[selected], fontFamily: PREVIEW_FONTS[selectedFont] }} aria-label="Okuma önizlemesi">
      Her hikâye bir okurla büyür: Iğdır'dan İstanbul'a şiir ve çağ.
    </p>
    {error && <p role="alert">{error}</p>}
    {changed && <div className="settings-actions"><Button onClick={save}>Kaydet</Button></div>}
  </div>;
}
