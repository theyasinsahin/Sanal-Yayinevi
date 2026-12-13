import UserProfileLink from '../../UI/UserProfileLink';
import CompactNumber from '../../UI/CompactNumber';
import { bookPath } from '../../../utils/publicPaths';
import React, { lazy, Suspense, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useMutation, useQuery } from '@apollo/client';
import { 
  Favorite,
  FavoriteBorder, 
  Pages, 
  Visibility as EyeIcon, 
  Comment as CommentIcon,
  TrendingUp,
  Share,
} from '@mui/icons-material';

import { GET_BOOK_CARD } from '../../../graphql/queries/book';
import { LIKE_BOOK_MUTATION } from '../../../graphql/mutations/book';
import { useRegistration } from '../../../hooks/useRegistration';
import { getOptimizedImage } from '../../../utils/ImageUtils';
import { useAuth } from '../../../context/AuthContext';

import { Typography } from '../../UI/Typography';
import PrintedBookCard from '../PrintedBookCard';
import ReasonBadge from '../../Recommendation/ReasonBadge';

import './BookCard.css';
import BookFundingProgress from './BookFundingProgress';
import { cardCategory } from './cardCategory';
import { bookStatusStamp, estimatedReadMinutes, isPopularBook } from '../../../utils/bookStatus';

const EXCERPT_LENGTH = 120;

// Share dialogs are downloaded only after the visitor opens them.
const ShareModal = lazy(() => import('../../Messaging/ShareModal'));
const SocialShareDialog = lazy(() => import('../../Sharing/SocialShareDialog'));

const BookCard = ({ book: bookProp, bookId, skeleton, reason }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const [shareOpen, setShareOpen] = useState(false);
  const [messageOpen, setMessageOpen] = useState(false);
  const [likeError, setLikeError] = useState(false);
  const requestRegistration = useRegistration();
  const [likeBook, { loading: liking }] = useMutation(LIKE_BOOK_MUTATION);

  const { data: bookData, loading: bookLoading, error: bookError } = useQuery(GET_BOOK_CARD, {
    variables: { id: bookId },
    skip: !!bookProp || !bookId,
  });

  if (skeleton || (!bookProp && bookLoading)) {
    return (
      <div className="book-card skeleton">
        <div className="skeleton-shimmer"></div>
      </div>
    );
  }

  if (bookError) return null;

  const book = bookProp || bookData?.getBookById;
  if (!book) return null;
  if (book.kind === 'PRINTED') return <PrintedBookCard book={book} />;

  const {
    title,
    description,
    imageUrl,
    pageCount,
    stats,
    id,
    commentCount,
    author,
    status,
  } = book;

  const displayAuthor    = author?.fullName || author?.username || 'Anonim';
  const finalCoverImage  = imageUrl
    ? getOptimizedImage(imageUrl, 300, 450)
    : '/images/book-placeholder.svg';
  const category = cardCategory(book);
  const readMinutes = estimatedReadMinutes(pageCount);
  const statusStamp = bookStatusStamp(status);
  const popular = isPopularBook(book);
  const excerpt = description && (description.length > EXCERPT_LENGTH ? `${description.substring(0, EXCERPT_LENGTH)}...` : description);

  const handleBookClick = () => navigate(bookPath(book), {
    state: { catalogReturn: ['/feed', '/printed-books'].includes(location.pathname) ? location.pathname + location.search : undefined },
  });

  // The heart likes the book without opening it. Guests are sent to sign up and come back to the book.
  const handleLikeClick = async event => {
    event.stopPropagation();
    if (!user) { requestRegistration({ action: 'like', bookId: id, returnTo: bookPath(book) }); return; }
    const liked = book.likedByViewer === true;
    const likes = stats?.likes || 0;
    setLikeError(false);
    try {
      await likeBook({
        variables: { bookId: id },
        optimisticResponse: { likeBook: { __typename: 'Book', id, publicPath: book.publicPath || null, likedBy: null, likedByViewer: !liked, stats: { __typename: 'BookStats', likes: Math.max(0, likes + (liked ? -1 : 1)), views: stats?.views || 0 } } },
      });
    } catch { setLikeError(true); }
  };

  const handleShareClick = (e) => {
    e.stopPropagation(); // kartın navigate'ini tetikleme
    setShareOpen(true);
  };

  return (
    <>
      <div className="book-card open-book-shell" onClick={handleBookClick}>
        <button type="button" className="book-card-open" aria-label={`Kitabı aç: ${title}`} onClick={event => { event.stopPropagation(); handleBookClick(); }} />

        <div className="card-media">
          <img
            src={finalCoverImage}
            alt={title}
            className="cover-image"
            loading="lazy"
            width={300} height={450} decoding="async"
            onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = '/images/book-placeholder.svg'; }}
          />

        </div>

        <div className="card-content">
          {/* Sağ sayfa: künye, destek ve sayaçlar. Sayfa içerik kadar uzar, hiçbir bilgi kırpılmaz. */}
          <div className="card-body">
            {category && <span className="book-category">{category}</span>}
            <Typography variant="h6" weight="bold" className="book-title" title={title}>
              {title}
            </Typography>

            {reason && <div className="book-card-reason"><ReasonBadge reason={reason} /></div>}

            <div className="book-author">
              <Typography variant="caption" color="muted">Yazar:</Typography>
              <Typography variant="caption" weight="medium" color="primary">
                <UserProfileLink user={author}>{displayAuthor}</UserProfileLink>
              </Typography>
            </div>

            {pageCount > 0 && (
              <p className="book-meta">
                <Pages aria-hidden="true" />
                <span>{pageCount} sayfa</span>
                <span className="book-meta-sep" aria-hidden="true">·</span>
                <span>~{readMinutes} dk okuma</span>
              </p>
            )}

            {(statusStamp || popular) && (
              <div className="book-stamps">
                {statusStamp && <span className="stamp book-status-stamp">{statusStamp}</span>}
                {popular && <span className="stamp book-popular-stamp"><TrendingUp aria-hidden="true" />Popüler</span>}
              </div>
            )}

            {excerpt && <p className="book-excerpt">{excerpt}</p>}
          </div>

          <BookFundingProgress funding={book.fundingSummary} />

          <div className="card-stats">
            <div className="stat-item" title="Görüntülenme">
              <EyeIcon className="stat-icon" />
              <CompactNumber value={stats?.views} label="görüntülenme" />
            </div>
            <div className="stat-item" title="Yorumlar">
              <CommentIcon className="stat-icon" />
              <CompactNumber value={commentCount} label="yorum" />
            </div>
            {status !== 'DRAFT' ? <button type="button" className={`stat-item book-card-like-btn${book.likedByViewer ? ' is-liked' : ''}`}
              aria-pressed={book.likedByViewer === true} disabled={liking}
              aria-label={`${title} kitabını ${book.likedByViewer ? 'beğenmekten vazgeç' : 'beğen'}`}
              title={likeError ? 'Beğeni kaydedilemedi, tekrar deneyin' : book.likedByViewer ? 'Beğendin' : 'Beğen'}
              onClick={handleLikeClick}>
              {book.likedByViewer ? <Favorite className="stat-icon" /> : <FavoriteBorder className="stat-icon" />}
              <CompactNumber value={stats?.likes} label="beğeni" />
            </button> : <div className="stat-item" title="Beğeniler">
              <FavoriteBorder className="stat-icon" />
              <CompactNumber value={stats?.likes} label="beğeni" />
            </div>}

            {/* Sosyal paylaşım ve mevcut Betik mesajlaşması */}
            {(status !== 'DRAFT' || user) && (
              <button
                className="stat-item book-card-share-btn"
                title="Kitabı paylaş"
                aria-label="Kitabı paylaş"
                onClick={handleShareClick}
              >
                <Share className="stat-icon" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ShareModal */}
      {shareOpen && (<Suspense fallback={null}>
        <SocialShareDialog target={{ type: 'BOOK', id }} onClose={() => setShareOpen(false)} onSendInBetik={user ? () => setMessageOpen(true) : undefined} />
      </Suspense>)}
      {messageOpen && (<Suspense fallback={null}>
        <ShareModal
          isOpen={messageOpen}
          onClose={() => setMessageOpen(false)}
          type="BOOK"
          attachedBookId={id}
          attachedBook={book}
          currentUserId={user?.id}
        />
      </Suspense>)}
    </>
  );
};

export default BookCard;
