import React, { useState } from 'react';
import ImageUpload from '../../ImageUpload';
import { Input } from '../../UI/Input';
import { IMAGE_UPLOAD_ENABLED } from '../../../config/integrations';
import './PrintedCoverField.css';

/** The cover of a printed book: upload a picture or give its web address. Both end up in `imageUrl`. */
export default function PrintedCoverField({ value, onChange, disabled, onLoadingChange }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const loading = state => { setBusy(state); onLoadingChange?.(state); };
  return <div className="printed-cover-field">
    {IMAGE_UPLOAD_ENABLED && <div className="printed-cover-field__frame">
      <ImageUpload currentImage={value} label="Kapak görseli yükle" chooseCrop cropTitle="Kapakta görünecek alanı seç" maxWidth={1200}
        disabled={disabled} onLoadingChange={loading} onError={setError} onUploadSuccess={url => { setError(''); onChange(url); }} />
    </div>}
    <div className="printed-cover-field__text">
      <Input label="Kapak görseli bağlantısı (isteğe bağlı)" name="imageUrl" type="url" value={value} onChange={event => { setError(''); onChange(event.target.value); }}
        disabled={disabled || busy} placeholder="https://…" maxLength={1500} />
      {IMAGE_UPLOAD_ENABLED && <p className="printed-cover-field__hint" role={error ? 'alert' : undefined} aria-live="polite">
        {error || (busy ? 'Kapak yükleniyor…' : 'Alana tıklayıp bir görsel seçin ya da görselin bağlantısını yapıştırın. JPEG, PNG veya WebP; en fazla 8 MB.')}
      </p>}
    </div>
  </div>;
}
