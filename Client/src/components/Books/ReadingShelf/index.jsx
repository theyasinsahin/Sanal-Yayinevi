import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@apollo/client';
import { useAuth } from '../../../context/AuthContext';
import { Button } from '../../UI/Button';
import BookCard from '../BookCard';
import { GET_READING_SHELF } from '../../../graphql/readingShelf';
import './ReadingShelf.css';

const COPY = {
  STARTED: {
    label: 'Okumaya başladıklarım', count: total => `${total} kitap yarım kaldı.`,
    own: 'Henüz yarım bıraktığın bir kitap yok.', other: 'Henüz okumaya başlanmış bir kitap yok.',
  },
  FINISHED: {
    label: 'Okumayı bitirdiklerim', count: total => `${total} kitap bitirildi.`,
    own: 'Okuyup bitirdiğin dijital ve basılı kitaplar burada toplanır.', other: 'Henüz bitirilmiş bir kitap yok.',
  },
};

/** One reading shelf of a profile: started (digital, unfinished) or finished (digital + printed). */
export default function ReadingShelf({ userId, shelf }) {
  const { user } = useAuth();
  const own = user?.id === userId;
  const copy = COPY[shelf];
  const [page, setPage] = useState(1);
  const { data, loading, error, refetch } = useQuery(GET_READING_SHELF, { variables: { userId, shelf, page }, fetchPolicy: 'cache-and-network' });
  const result = data?.getReadingShelf;
  useEffect(() => { setPage(1); }, [shelf, userId]);
  useEffect(() => { if (result && page > Math.max(1, result.totalPages)) setPage(Math.max(1, result.totalPages)); }, [result, page]);

  return <section className="reading-shelf" aria-label={copy.label}>
    {loading && !result && <p role="status">Raf yükleniyor…</p>}
    {error && !result && <p role="alert">Raf yüklenemedi. <Button variant="link" onClick={() => refetch().catch(() => {})}>Tekrar dene</Button></p>}
    {result && !result.canView && <p>Bu kullanıcının kitaplığı gizli.</p>}
    {result?.canView && <>
      <p className="reading-shelf__count">{result.total ? copy.count(result.total) : own ? copy.own : copy.other}</p>
      {result.total === 0 && own && shelf === 'STARTED' && <p><Link to="/" className="ui-text-link">Yeni bir kitap keşfet</Link></p>}
      <ul className="reading-shelf__grid">
        {result.items.map(item => <li key={`${item.source}:${item.book.id}`} className="reading-shelf__item">
          <BookCard book={item.book} />
          <p className="reading-shelf__meta">
            {item.source === 'PRINTED' && <span className="reading-shelf__tag">Basılı</span>}
            <span>{shelf === 'FINISHED' ? 'Bitirildi' : 'Son okuma'}: {new Date(item.at).toLocaleDateString('tr-TR')}</span>
          </p>
        </li>)}
      </ul>
      {result.totalPages > 1 && <div className="reading-shelf__pager">
        <Button variant="outline" disabled={loading || page <= 1} onClick={() => setPage(value => value - 1)}>Önceki</Button>
        <span>{page} / {result.totalPages}</span>
        <Button variant="outline" disabled={loading || page >= result.totalPages} onClick={() => setPage(value => value + 1)}>Sonraki</Button>
      </div>}
    </>}
  </section>;
}
