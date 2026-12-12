import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@apollo/client';
import { WhatshotOutlined, AccessTimeOutlined, ArrowBack } from '@mui/icons-material';
import { GET_BOOK_QUOTES } from '../../graphql/queries/quote';
import { GET_BOOK_CARD } from '../../graphql/queries/book';
import { MainLayout } from '../../components/Layout/MainLayout';
import { PageMasthead } from '../../components/UI/PageMasthead';
import { Container } from '../../components/UI/Container';
import { Button } from '../../components/UI/Button';
import QuoteCard from '../../components/Quote/QuoteCard';
import { bookPath } from '../../utils/publicPaths';
import './BookQuotesPage.css';

export const BOOK_QUOTES_PAGE_SIZE = 20;

/** All public quotes of one book, most liked or newest first, loaded 20 at a time. */
export default function BookQuotesPage() {
  const { bookId } = useParams();
  const [sortBy, setSortBy] = useState('popular');
  const [loadingMore, setLoadingMore] = useState(false);
  const { data: bookData } = useQuery(GET_BOOK_CARD, { variables: { id: bookId } });
  const { data, loading, error, fetchMore, refetch } = useQuery(GET_BOOK_QUOTES, {
    variables: { bookId, limit: BOOK_QUOTES_PAGE_SIZE, offset: 0, sortBy }, fetchPolicy: 'cache-and-network',
  });
  const book = bookData?.getBookById;
  const page = data?.getBookQuotes;
  const quotes = page?.items || [];
  const total = page?.total || 0;

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      await fetchMore({ variables: { offset: quotes.length }, updateQuery: (previous, { fetchMoreResult }) => {
        const next = fetchMoreResult?.getBookQuotes;
        if (!next || !previous?.getBookQuotes) return previous;
        const seen = new Set(previous.getBookQuotes.items.map(item => item.id));
        return { getBookQuotes: { ...next, items: [...previous.getBookQuotes.items, ...next.items.filter(item => !seen.has(item.id))] } };
      } });
    } finally { setLoadingMore(false); }
  };

  return (
    <MainLayout>
      <div className="book-quotes-page">
        <Container maxWidth="3xl">
          {book && <Link to={bookPath(book)} className="back-link"><ArrowBack fontSize="small" aria-hidden="true" /> Kitaba dön</Link>}
          <PageMasthead eyebrow="Alıntılar" title={book ? <><em>{book.title}</em> alıntıları</> : 'Kitabın alıntıları'}
            description={page ? `${total.toLocaleString('tr-TR')} herkese açık alıntı` : undefined} />
          <div className="book-quotes-sort" role="group" aria-label="Sıralama">
            <button type="button" className={`book-quotes-sort__btn${sortBy === 'popular' ? ' is-active' : ''}`} aria-pressed={sortBy === 'popular'} onClick={() => setSortBy('popular')}>
              <WhatshotOutlined fontSize="small" aria-hidden="true" /> En beğenilen</button>
            <button type="button" className={`book-quotes-sort__btn${sortBy === 'newest' ? ' is-active' : ''}`} aria-pressed={sortBy === 'newest'} onClick={() => setSortBy('newest')}>
              <AccessTimeOutlined fontSize="small" aria-hidden="true" /> En yeni</button>
          </div>
          {error && !page && <p role="alert" className="ui-notice">Alıntılar yüklenemedi. <button type="button" className="ui-text-link" onClick={() => refetch()}>Tekrar dene</button></p>}
          {loading && !page && <p role="status">Alıntılar yükleniyor…</p>}
          {page && !quotes.length && <p className="book-quotes-empty">Bu kitaptan henüz herkese açık alıntı yok.</p>}
          <div className="book-quotes-list">{quotes.map(quote => <QuoteCard key={quote.id} quote={quote} showBookSource={false} />)}</div>
          {quotes.length < total && <div className="book-quotes-more">
            <Button variant="outline" onClick={loadMore} isLoading={loadingMore}>Daha fazla alıntı</Button>
          </div>}
        </Container>
      </div>
    </MainLayout>
  );
}
