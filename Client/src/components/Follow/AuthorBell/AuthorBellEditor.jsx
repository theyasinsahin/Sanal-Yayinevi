import React, { useId } from 'react';
import { useMutation } from '@apollo/client';
import { UPDATE_AUTHOR_SUBSCRIPTION, UNSUBSCRIBE_FROM_AUTHOR, MY_AUTHOR_SUBSCRIPTION, MY_AUTHOR_SUBSCRIPTIONS } from '../../../graphql/authorSubscription';

const CHAPTER_MODES = [
  { value: 'ALL', label: 'Tüm kitaplarında' },
  { value: 'SELECTED', label: 'Yalnız seçtiğim kitaplarda' },
  { value: 'NONE', label: 'Hiçbirinde' },
];

/**
 * Choices for one author's bell. Every change is saved at once; "Zili kapat" removes the bell.
 * `subscription` comes from MY_AUTHOR_SUBSCRIPTION(S), so it already lists the author's books.
 */
export default function AuthorBellEditor({ subscription, authorName, onError, onRemoved }) {
  const id = useId();
  const { authorId, books = [] } = subscription;
  const refetchQueries = [{ query: MY_AUTHOR_SUBSCRIPTION, variables: { authorId } }, { query: MY_AUTHOR_SUBSCRIPTIONS }];
  const [update, { loading }] = useMutation(UPDATE_AUTHOR_SUBSCRIPTION, { refetchQueries });
  const [remove, { loading: removing }] = useMutation(UNSUBSCRIBE_FROM_AUTHOR, { refetchQueries });
  const save = async input => {
    try { await update({ variables: { authorId, input } }); } catch (error) { onError?.(error.message || 'Zil ayarı kaydedilemedi.'); }
  };
  const close = async () => {
    try { await remove({ variables: { authorId } }); onRemoved?.(); } catch (error) { onError?.(error.message || 'Zil kapatılamadı.'); }
  };
  const toggleBook = bookId => save({ chapterBookIds: subscription.chapterBookIds.includes(bookId)
    ? subscription.chapterBookIds.filter(item => item !== bookId) : [...subscription.chapterBookIds, bookId] });
  const busy = loading || removing;

  return <div className="author-bell-editor" aria-busy={busy}>
    <p className="author-bell-editor__intro">{authorName ? `${authorName} için` : 'Bu yazar için'} hangi olaylarda bildirim alacaksın?</p>
    <label className="author-bell-option"><input type="checkbox" checked={subscription.newBook} disabled={busy}
      onChange={event => save({ newBook: event.target.checked })} /><span>Yeni kitap yayınlayınca</span></label>
    <fieldset className="author-bell-chapters" disabled={busy}>
      <legend>Yeni bölüm eklenince</legend>
      {CHAPTER_MODES.map(mode => <label key={mode.value} className="author-bell-option">
        <input type="radio" name={`${id}-chapter`} checked={subscription.newChapter === mode.value} onChange={() => save({ newChapter: mode.value })} />
        <span>{mode.label}</span>
      </label>)}
      {subscription.newChapter === 'SELECTED' && (books.length
        ? <ul className="author-bell-books" aria-label="Bölümleri izlenecek kitaplar">
          {books.map(book => <li key={book.id}><label className="author-bell-option">
            <input type="checkbox" checked={subscription.chapterBookIds.includes(book.id)} onChange={() => toggleBook(book.id)} /><span>{book.title}</span>
          </label></li>)}
        </ul>
        : <p className="author-bell-hint">Henüz yayınlanmış bir kitabı yok; yayınlandıkça burada seçebilirsin.</p>)}
    </fieldset>
    <label className="author-bell-option"><input type="checkbox" checked={subscription.campaign} disabled={busy}
      onChange={event => save({ campaign: event.target.checked })} /><span>Basım kampanyası başlatınca</span></label>
    <label className="author-bell-option"><input type="checkbox" checked={subscription.publicRoom} disabled={busy}
      onChange={event => save({ publicRoom: event.target.checked })} /><span>Herkese açık bir oda açınca</span></label>
    <button type="button" className="ui-text-link author-bell-close" onClick={close} disabled={busy}>Zili kapat</button>
  </div>;
}
