import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@apollo/client';
import { GET_BOOK_TOP_QUOTES } from '../../../graphql/queries/quote';
import QuoteCard from '../../Quote/QuoteCard';
import { Typography } from '../../UI/Typography';
import { readerPath } from '../../../utils/publicPaths';
import './BookQuotesSection.css';

export const bookQuotesPath = book => `/quotes/book/${book.id}`;

/** The book page shows its three most liked public quotes (no spoilers) and links to all of them. */
export default function BookQuotesSection({ book }) {
  const { data, loading, error } = useQuery(GET_BOOK_TOP_QUOTES, { variables: { bookId: book.id }, skip: !book?.id });
  const top = data?.top?.items || [];
  const total = data?.all?.total || 0;
  if (error) return null;
  return (
    <section className="detail-quotes" aria-labelledby="detail-quotes-title">
      <div className="detail-quotes__head">
        <Typography variant="h5" tag="h2" className="detail-section-title" id="detail-quotes-title"><span className="detail-quotes__mark" aria-hidden="true">“</span>Alıntılar</Typography>
        {total > 0 && <Link to={bookQuotesPath(book)} className="ui-text-link detail-quotes__all">Tümünü gör ({total.toLocaleString('tr-TR')})</Link>}
      </div>
      {loading && !data ? <p role="status" className="detail-quotes__status">Alıntılar yükleniyor…</p>
        : top.length ? <div className="detail-quotes__list">{top.map(quote => <QuoteCard key={quote.id} quote={quote} showBookSource={false} />)}</div>
          : <p className="detail-quotes__status">{total > 0
            ? 'Bu kitabın alıntılarının hepsi sürprizbozan olarak işaretli; görmek için tümünü açabilirsin.'
            : <>Henüz alıntı yok. <Link to={readerPath(book)} className="ui-text-link">Okurken</Link> beğendiğin satırı seçerek ilk alıntıyı sen ekle.</>}</p>}
    </section>
  );
}
