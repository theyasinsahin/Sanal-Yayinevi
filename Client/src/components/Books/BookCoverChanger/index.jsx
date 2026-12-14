import React, { useState } from 'react';
import { useMutation } from '@apollo/client';
import ImageUpload from '../../ImageUpload';
import { UPDATE_BOOK_COVER } from '../../../graphql/mutations/book';
import './BookCoverChanger.css';

/** The current cover of a book with "Kapağı değiştir": pick a picture, choose the visible part, and it replaces the cover. */
export default function BookCoverChanger({ book, onChanged, showToast }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [save, { loading }] = useMutation(UPDATE_BOOK_COVER);
  const replace = async imageUrl => {
    setError('');
    try {
      await save({ variables: { bookId: book.id, imageUrl } });
      showToast?.('Kapak değiştirildi.', 'success');
      onChanged?.(imageUrl);
    } catch (failure) { setError(failure.message || 'Kapak değiştirilemedi.'); }
  };
  return <div className="book-cover-changer">
    <div className="book-cover-changer__frame">
      <ImageUpload currentImage={book.imageUrl} label="Kapağı değiştir" chooseCrop cropTitle="Yeni kapakta görünecek alanı seç"
        disabled={loading} onLoadingChange={setBusy} onError={setError} onUploadSuccess={replace} />
    </div>
    <p className="book-cover-changer__hint" role={error ? 'alert' : undefined} aria-live="polite">
      {error || (busy || loading ? 'Kapak güncelleniyor…' : 'Kapağa tıklayarak yeni bir görsel seç. JPEG, PNG veya WebP; en fazla 8 MB.')}
    </p>
  </div>;
}
