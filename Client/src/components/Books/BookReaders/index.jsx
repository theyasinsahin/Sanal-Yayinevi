import React, { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@apollo/client';
import { Button } from '../../UI/Button';
import EntitlementCard from '../../Packages/EntitlementCard';
import { lockedBy } from '../../../utils/packages';
import { BOOK_READER_TOTALS, GET_BOOK_READERS } from '../../../graphql/readingShelf';
import { profilePath } from '../../../utils/publicPaths';
import './BookReaders.css';

function ReaderList({ bookId }) {
  const [page, setPage] = useState(1);
  const { data, loading, error, refetch } = useQuery(GET_BOOK_READERS, { variables: { bookId, page }, fetchPolicy: 'cache-and-network' });
  const readers = data?.getBookReaders, locked = lockedBy(error);
  if (loading && !readers) return <p role="status">Okurlar yükleniyor…</p>;
  if (locked) return <EntitlementCard {...locked} title="Kitabını kimler okudu?"><p>Toplam okur ve bitiren sayısı her yazara açık. Adını göstermeye izin veren okurların listesi ise bir pakette.</p></EntitlementCard>;
  if (error && !readers) return <p role="alert">Okurlar yüklenemedi. <Button variant="link" onClick={() => refetch().catch(() => {})}>Tekrar dene</Button></p>;
  if (!readers) return null;
  if (!readers.items.length) return <p className="book-readers__empty">Henüz kimse bu kitabı okumaya başlamadı.</p>;
  return <>
    <ul className="book-readers__list">
      {readers.items.map(item => <li key={item.id} className="book-readers__item">
        {item.reader
          ? <Link to={profilePath(item.reader)} className="ui-text-link">{item.reader.fullName || item.reader.username}</Link>
          : <span className="book-readers__hidden">Gizli okur</span>}
        <span className="book-readers__state">
          {item.isCompleted ? 'Bitirdi' : `Okuyor${item.completedChapterCount ? ` · ${item.completedChapterCount} bölüm` : ''}`}
          {' · '}{new Date(item.lastReadAt).toLocaleDateString('tr-TR')}
        </span>
      </li>)}
    </ul>
    {readers.totalPages > 1 && <div className="book-readers__pager">
      <Button variant="outline" size="small" disabled={loading || page <= 1} onClick={() => setPage(value => value - 1)}>Önceki</Button>
      <span>{page} / {readers.totalPages}</span>
      <Button variant="outline" size="small" disabled={loading || page >= readers.totalPages} onClick={() => setPage(value => value + 1)}>Sonraki</Button>
    </div>}
  </>;
}

/** "Kitabımı kimler okudu": the free counter and, on demand, the paged list of names from the author package. The server decides both. */
export default function BookReaders({ bookId }) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const { data, error } = useQuery(BOOK_READER_TOTALS, { variables: { bookId }, fetchPolicy: 'cache-and-network' });
  const summary = data?.bookReaderTotals;
  if (error && !summary) return null;
  return <section className="book-readers" aria-label="Kitabı okuyanlar">
    <button type="button" className="book-readers__toggle" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(value => !value)}>
      <span>Okurlar</span>
      <span className="book-readers__count">{summary ? `${summary.total} okur · ${summary.finished} bitirdi` : '…'}</span>
    </button>
    {open && <div id={panelId} className="book-readers__panel"><ReaderList bookId={bookId} /></div>}
  </section>;
}
