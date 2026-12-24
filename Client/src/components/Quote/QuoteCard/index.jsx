import CompactNumber from '../../UI/CompactNumber';
import { bookPath, profilePath } from '../../../utils/publicPaths';
import MentionInput from '../../Mentions/MentionInput';
import ConfirmDialog from '../../UI/ConfirmDialog';
import MentionText from '../../Mentions/MentionText';
import useContentTarget from '../../../hooks/useContentTarget';
// src/components/Quote/QuoteCard/index.jsx
import React, { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { 
  Favorite, FavoriteBorder, FormatQuote, Person, 
  Repeat, ChatBubbleOutline, Delete, Send
} from '@mui/icons-material';
import { Link, useLocation } from 'react-router-dom';
import { 
  TOGGLE_QUOTE_LIKE_MUTATION, 
  REPOST_QUOTE_MUTATION,
  ADD_QUOTE_COMMENT_MUTATION,
  DELETE_QUOTE_COMMENT_MUTATION,
  UNREPOST_QUOTE_MUTATION
} from '../../../graphql/mutations/quote';
import { GET_QUOTE_COMMENTS } from '../../../graphql/queries/quote';
import { useAuth } from '../../../context/AuthContext';
import './QuoteCard.css';

import ReportButton from '../../Moderation/ReportButton';
import ReviewBadge from '../../Moderation/ReviewBadge';
import ShareModal from '../../Messaging/ShareModal';
import SocialShareDialog from '../../Sharing/SocialShareDialog';
import { IosShare } from '@mui/icons-material';
import { useRegistration, useRestoredRegistration } from '../../../hooks/useRegistration';

// useAuth zaten import edilmiş, değişiklik yok

function CommentContent({ comment }) {
  const targetRef = useContentTarget(`quote-comment-${comment.id}`);
  return <p id={`quote-comment-${comment.id}`} ref={targetRef} tabIndex={-1} className="quote-card-comment-content"><MentionText>{comment.content}</MentionText></p>;
}

const QuoteCard = ({ quote, showBookSource = true }) => {
  const { hash, pathname } = useLocation();
  const { user } = useAuth();
  const requestRegistration = useRegistration();
  const restoredComment = useRestoredRegistration('quote-comment', { quoteId: quote.id });
  const restoredRepost = useRestoredRegistration('repost', { quoteId: quote.id });
  useRestoredRegistration('like', { quoteId: quote.id });
  const isPrivate = quote.visibility === 'PRIVATE' || quote.originalQuote?.visibility === 'PRIVATE';

  // --- Like state ---
  const isLikedFromServer = user ? (quote.likedBy || []).includes(user.id) : false;
  const [optimisticLiked, setOptimisticLiked] = useState(null);
  const [optimisticCount, setOptimisticCount] = useState(null);
  const isLiked = optimisticLiked !== null ? optimisticLiked : isLikedFromServer;
  const likeCount = optimisticCount !== null ? optimisticCount : (quote.likedBy?.length || 0);

  // --- Repost state ---
  const alreadyReposted = user ? (quote.repostedBy || []).includes(user.id) : false;
  const [showRepostInput, setShowRepostInput] = useState(false);
  const [confirmUnrepost, setConfirmUnrepost] = useState(false);
  const [commentToDelete, setCommentToDelete] = useState(null);
  const [repostComment, setRepostComment] = useState('');
  const [repostDone, setRepostDone] = useState(alreadyReposted);

  // --- Yorum state ---
  const [showComments, setShowComments] = useState(false);
  useEffect(() => {
    if (pathname === `/quotes/${quote.id}` && hash.startsWith('#quote-comment-')) setShowComments(true);
  }, [hash, pathname, quote.id]);
  const [commentText, setCommentText] = useState('');
  // The list loads only when opened, so the count shown on the button follows what this card added or removed.
  const [commentDelta, setCommentDelta] = useState(0);
  useEffect(() => { if (restoredComment) { setCommentText(restoredComment.draft || ''); setShowComments(true); } }, [restoredComment]);
  useEffect(() => { if (restoredRepost) { setRepostComment(restoredRepost.draft || ''); setShowRepostInput(true); } }, [restoredRepost]);

  const [shareOpen, setShareOpen] = useState(false);
  const [messageOpen, setMessageOpen] = useState(false);

  // QuoteCard'da state ekle:
  const [spoilerRevealed, setSpoilerRevealed] = useState(false);

  // Mevcut repost state'lerinin yanına ekle
  const [failure, setFailure] = useState('');
  const [optimisticRepostCount, setOptimisticRepostCount] = useState(null);
  const repostCount = optimisticRepostCount !== null 
    ? optimisticRepostCount 
    : (quote.repostedBy?.length || 0);

  // isSpoiler kontrolü:
  const showSpoiler = quote.isSpoiler && !spoilerRevealed;

  // --- Mutations ---
  const [toggleLike] = useMutation(TOGGLE_QUOTE_LIKE_MUTATION);
  const [repostQuote, { loading: reposting }] = useMutation(REPOST_QUOTE_MUTATION);
  const [addComment, { loading: commenting }] = useMutation(ADD_QUOTE_COMMENT_MUTATION);
  const [deleteComment] = useMutation(DELETE_QUOTE_COMMENT_MUTATION);
  const [unrepostQuote] = useMutation(UNREPOST_QUOTE_MUTATION);

  // --- Yorumları çek (sadece açıkken) ---
  const { data: commentsData, refetch: refetchComments } = useQuery(GET_QUOTE_COMMENTS, {
    variables: { quoteId: quote.id },
    skip: !showComments || isPrivate,
  });
  const comments = commentsData?.getQuoteComments || [];

  // --- Handlers ---
  const handleLike = async () => {
    if (!user) return requestRegistration({ action: 'like', quoteId: quote.id, returnTo: `/quotes/${quote.id}` });
    const currentLiked = optimisticLiked !== null ? optimisticLiked : isLikedFromServer;
    const currentCount = optimisticCount !== null ? optimisticCount : (quote.likedBy?.length || 0);
    setOptimisticLiked(!currentLiked);
    setOptimisticCount(currentLiked ? currentCount - 1 : currentCount + 1);
    try {
      await toggleLike({ variables: { id: quote.id } });
    } catch {
      setOptimisticLiked(currentLiked);
      setOptimisticCount(currentCount);
    }
  };

  const handleRepost = async () => {
    if (!user) return requestRegistration({ action: 'repost', quoteId: quote.id, draft: repostComment, returnTo: `/quotes/${quote.id}` });

    const originalId = quote.isRepost ? quote.originalQuote?.id : quote.id;

    if (repostDone) {
      // --- Unrepost ---
      setOptimisticRepostCount((quote.repostedBy?.length || 0) - 1);
      setRepostDone(false);
      try {
        await unrepostQuote({ variables: { originalQuoteId: originalId } });
      } catch (err) {
        setOptimisticRepostCount(null);
        setRepostDone(true);
        console.error(err.message);
      }
    } else {
      // --- Repost ---
      const comment = repostComment;
      setFailure('');
      setOptimisticRepostCount((quote.repostedBy?.length || 0) + 1);
      setRepostDone(true);
      setShowRepostInput(false);
      setRepostComment('');
      try {
        await repostQuote({
          variables: {
            originalQuoteId: originalId,
            repostComment: repostComment.trim() || null,
            isSpoiler: quote.isSpoiler || false,
          },
        });
      } catch (err) {
        setOptimisticRepostCount(null);
        setRepostDone(false);
        // Give the text back, so that a refused note can be corrected.
        setRepostComment(comment);
        setShowRepostInput(true);
        setFailure(err.message);
      }
    }
  };

  const handleAddComment = async () => {
    if (!user) return requestRegistration({ action: 'quote-comment', quoteId: quote.id, draft: commentText, returnTo: `/quotes/${quote.id}` });
    if (!commentText.trim() || !user) return;
    setFailure('');
    try {
      await addComment({ variables: { quoteId: quote.id, content: commentText.trim() } });
      setCommentText('');
      setCommentDelta(delta => delta + 1);
      refetchComments();
    } catch (err) {
      setFailure(err.message);
    }
  };

  const handleDeleteComment = async (commentId) => {
    try {
      await deleteComment({ variables: { id: commentId } });
      setCommentDelta(delta => delta - 1);
      refetchComments();
    } catch (err) {
      console.error(err);
    }
  };

  const timeAgo = (dateValue) => {
    if (!dateValue) return '...';
    let timestamp = dateValue.seconds ? dateValue.seconds * 1000 : Number(dateValue);
    const date = new Date(timestamp);
    const diff = Date.now() - date.getTime();
    if (isNaN(diff)) return '';
    const totalSeconds = Math.max(0, Math.floor(diff / 1000));
    const mins = Math.floor(totalSeconds / 60);
    const hours = Math.floor(totalSeconds / 3600);
    const days = Math.floor(totalSeconds / 86400);
    if (mins < 1) return 'Az önce';
    if (mins < 60) return `${mins}dk önce`;
    if (hours < 24) return `${hours}sa önce`;
    return `${days}g önce`;
  };

  // Repost ise orijinal alıntıyı göster
  const displayQuote = quote.isRepost && quote.originalQuote ? quote.originalQuote : quote;
  const displayUser = quote.user;
  if (isPrivate && (quote.isRepost || user?.id !== quote.user?.id)) return null;

  return (
    <div className="quote-card">
      {isPrivate && <span className="quote-private-badge">Özel · Sadece ben</span>}

      <ReviewBadge item={quote} own={user?.id === quote.user?.id} />

      {/* Repost header — bu kişi repostladı */}
      {quote.isRepost && (
        <div className="quote-card-repost-header">
          <Repeat fontSize="small" />
          <Link to={profilePath(displayUser)} className="quote-card-repost-user">
            @{displayUser?.username}
          </Link>
          <span>yeniden paylaştı</span>
        </div>
      )}

      {/* Repost yorumu */}
      {quote.isRepost && quote.repostComment && (
        <p className="quote-card-repost-comment">"<MentionText>{quote.repostComment}</MentionText>"</p>
      )}

      {/* Alıntı Metni */}
<div className="quote-card-text-wrapper">
  <FormatQuote className="quote-card-icon open" />
  
  <div className={`quote-text-container ${showSpoiler ? 'is-spoiler' : ''}`}>
    <blockquote className="quote-card-text">{displayQuote.text}</blockquote>
    
    {showSpoiler && (
      <button type="button" className="spoiler-overlay" onClick={() => setSpoilerRevealed(true)} aria-label="Sürprizbozan içeriyor, alıntıyı göster">
        <span className="spoiler-icon" aria-hidden="true">⚠️</span>
        <span className="spoiler-label">Sürprizbozan içeriyor</span>
        <span className="spoiler-hint">Görmek için tıkla</span>
      </button>
    )}
  </div>
  {/* Açılan sürprizbozan tekrar gizlenebilir. */}
  {quote.isSpoiler && spoilerRevealed && (
    <button type="button" className="spoiler-rehide" onClick={() => setSpoilerRevealed(false)}>Sürprizbozanı gizle</button>
  )}

  <FormatQuote className="quote-card-icon close" />
</div>

      {/* Not (orijinal alıntının notu) */}
      {displayQuote.note && (
        <p className="quote-card-note">"<MentionText>{displayQuote.note}</MentionText>"</p>
      )}

      {/* Repost ise orijinal kullanıcıyı göster */}
      {quote.isRepost && quote.originalQuote?.user && (
        <div className="quote-card-original-user">
          <span>Orijinal alıntı:</span>
          <Link to={profilePath(quote.originalQuote.user)}>
            @{quote.originalQuote.user.username}
          </Link>
        </div>
      )}

      {/* Kaynak */}
      {showBookSource && displayQuote.book && (
        <Link to={bookPath(displayQuote.book)} className="quote-card-source">
          {displayQuote.book.imageUrl && (
            <img src={displayQuote.book.imageUrl} alt={displayQuote.book.title} className="quote-card-book-cover" />
          )}
          <div className="quote-card-source-info">
            <span className="quote-card-book-title">{displayQuote.book.title}</span>
            {displayQuote.chapterTitle && (
              <span className="quote-card-chapter">{displayQuote.chapterTitle}</span>
            )}
            {displayQuote.pageNumber && <span className="quote-card-chapter">Sayfa {displayQuote.pageNumber}</span>}
          </div>
        </Link>
      )}

      {/* Footer */}
      {!showBookSource && (displayQuote.chapterTitle || displayQuote.pageNumber) && <p className="quote-card-chapter">{displayQuote.chapterTitle}{displayQuote.pageNumber ? ` · Sayfa ${displayQuote.pageNumber}` : ''}</p>}
      <div className="quote-card-footer">
        <Link to={profilePath(displayUser)} className="quote-card-user">
          {displayUser?.profilePicture ? (
            <img src={displayUser.profilePicture} alt={displayUser.username} className="quote-card-avatar" />
          ) : (
            <div className="quote-card-avatar-placeholder"><Person fontSize="small" /></div>
          )}
          <span>@{displayUser?.username}</span>
        </Link>

        <div className="quote-card-actions">
          <span className="quote-card-time">{timeAgo(quote.createdAt)}</span>
          {!isPrivate && <>

          {/* Yorum */}
          <button
            className="quote-card-action-btn"
            onClick={() => setShowComments(!showComments)}
          >
            <ChatBubbleOutline fontSize="small" />
            <CompactNumber value={Math.max(0, (quote.commentCount || 0) + commentDelta)} label="yorum" />
          </button>

          {/* Repost */}
          {user && !quote.isRepost && (
            <button
              className={`quote-card-action-btn ${repostDone ? 'reposted' : ''}`}
              onClick={() => repostDone ? setConfirmUnrepost(true) : setShowRepostInput(!showRepostInput)}
              title={repostDone ? 'Yeniden paylaşımı geri al' : 'Yeniden Paylaş'}
            >
              <Repeat fontSize="small" />
              <CompactNumber value={repostCount} label="yeniden paylaşım" />
            </button>
          )}

          {/* Beğeni */}
          <button
            className={`quote-card-like-btn ${isLiked ? 'liked' : ''}`}
            onClick={handleLike}
          >
            {isLiked ? <Favorite fontSize="small" /> : <FavoriteBorder fontSize="small" />}
            <CompactNumber value={likeCount} label="beğeni" />
          </button>

          {/* Herkese açık alıntının sosyal paylaşımı */}
            <button
              className="quote-card-action-btn"
              title="Alıntıyı paylaş"
              aria-label="Alıntıyı paylaş"
              onClick={() => setShareOpen(true)}
            >
              <IosShare fontSize="small" />
            </button>
            <ReportButton type="QUOTE" id={quote.id} ownerId={quote.user?.id} iconOnly label="Alıntıyı şikayet et" />
          </>}
        </div>
      </div>

      {failure && <p className="ui-notice ui-notice--error" role="alert">{failure}</p>}

      {/* Repost input */}
      {!isPrivate && showRepostInput && !repostDone && (
        <div className="quote-card-repost-input">
          <MentionInput
            className="quote-card-textarea"
            placeholder="Yeniden paylaşım yorumu ekle... (isteğe bağlı)"
            value={repostComment}
            onChange={(e) => setRepostComment(e.target.value)}
            rows={2}
          />
          <div className="quote-card-repost-actions">
            <button 
              className="quote-card-cancel-btn"
              onClick={() => { setShowRepostInput(false); setRepostComment(''); }}
            >
              İptal
            </button>
            <button
              className="quote-card-repost-btn"
              onClick={handleRepost}
              disabled={reposting}
            >
              <Repeat fontSize="small" />
              {reposting ? 'Paylaşılıyor...' : 'Yeniden Paylaş'}
            </button>
          </div>
        </div>
      )}

      {/* Yorumlar */}
      {!isPrivate && showComments && (
        <div className="quote-card-comments">
          
          {/* Yorum input */}
          {(
            <div className="quote-card-comment-input">
              <MentionInput as="input"
                placeholder="Yorum yaz..."
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAddComment()}
                className="quote-card-comment-field"
              />
              <button
                className="quote-card-comment-send"
                onClick={handleAddComment}
                disabled={commenting || !commentText.trim()}
              >
                <Send fontSize="small" />
              </button>
            </div>
          )}

          {/* Yorum listesi */}
          {comments.length === 0 ? (
            <p className="quote-card-no-comments">Henüz yorum yok.</p>
          ) : (
            comments.map(comment => (
              <div key={comment.id} className="quote-card-comment-item">
                <div className="quote-card-comment-header">
                  {comment.user?.profilePicture ? (
                    <img src={comment.user.profilePicture} alt="" className="quote-card-comment-avatar" />
                  ) : (
                    <div className="quote-card-comment-avatar-placeholder"><Person fontSize="inherit" /></div>
                  )}
                  <Link to={profilePath(comment.user)} className="quote-card-comment-username">
                    @{comment.user?.username}
                  </Link>
                  <span className="quote-card-comment-time">{timeAgo(comment.createdAt)}</span>
                  {user?.id === comment.user?.id && (
                    <button
                      className="quote-card-comment-delete"
                      onClick={() => setCommentToDelete(comment.id)}
                      aria-label="Yorumu sil"
                    >
                      <Delete fontSize="inherit" />
                    </button>
                  )}
                  <ReportButton type="QUOTE_COMMENT" id={comment.id} ownerId={comment.user?.id} iconOnly label="Yorumu şikayet et" />
                </div>
                <CommentContent comment={comment} />
                <ReviewBadge item={comment} own={user?.id === comment.user?.id} />
              </div>
            ))
          )}
        </div>
      )}

      {confirmUnrepost && <ConfirmDialog title="Yeniden paylaşımı geri al" tone="danger" confirmLabel="Evet, geri al"
        message="Bu alıntıyı yeniden paylaşmaktan vazgeçmek istediğine emin misin? Paylaşım profilinden kalkar."
        onCancel={() => setConfirmUnrepost(false)} onConfirm={() => { setConfirmUnrepost(false); handleRepost(); }} />}

      {commentToDelete && <ConfirmDialog title="Yorumu sil" tone="danger" confirmLabel="Evet, sil"
        message="Bu yorumu silmek istediğine emin misin? Bu işlem geri alınamaz."
        onCancel={() => setCommentToDelete(null)} onConfirm={() => { const id = commentToDelete; setCommentToDelete(null); handleDeleteComment(id); }} />}

      {/* ShareModal */}
      {!isPrivate && shareOpen && (
        <SocialShareDialog target={{ type: 'QUOTE', id: displayQuote.id }} onClose={() => setShareOpen(false)} onSendInBetik={user ? () => setMessageOpen(true) : undefined} />
      )}
      {!isPrivate && messageOpen && (
        <ShareModal
          isOpen={messageOpen}
          onClose={() => setMessageOpen(false)}
          type="QUOTE"
          attachedQuoteId={displayQuote.id}
          attachedQuote={displayQuote}
          currentUserId={user?.id}
        />
      )}
    </div>
  );
};

export default QuoteCard;
