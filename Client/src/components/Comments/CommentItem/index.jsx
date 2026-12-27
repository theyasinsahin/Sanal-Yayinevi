import { useLocation } from 'react-router-dom';
import CompactNumber from '../../UI/CompactNumber';
import UserProfileLink from '../../UI/UserProfileLink';
import MentionInput from '../../Mentions/MentionInput';
import MentionText from '../../Mentions/MentionText';
import useContentTarget from '../../../hooks/useContentTarget';
import React, { useEffect, useState } from 'react';
import { useRegistration, useRestoredRegistration } from '../../../hooks/useRegistration';
import { useMutation } from '@apollo/client';
import { AccountCircle, FavoriteBorder, Favorite, Delete, Reply } from '@mui/icons-material';

// --- LOGIC ---
import { DELETE_COMMENT_MUTATION, TOGGLE_COMMENT_LIKE_MUTATION, REPLY_TO_COMMENT_MUTATION } from '../../../graphql/mutations/comment';
import { GET_COMMENTS_BY_BOOK_ID } from '../../../graphql/queries/comment';

// --- UI KIT ---
import { Button } from '../../UI/Button';
import { Typography } from '../../UI/Typography';
import { Input } from '../../UI/Input';
import ReportButton from '../../Moderation/ReportButton';
import ReviewBadge from '../../Moderation/ReviewBadge';

import './CommentItem.css';

const CommentItem = ({ comment, currentUserId, bookId, isReply = false }) => {
  const requestRegistration = useRegistration();
  const { pathname } = useLocation();
  const restored = useRestoredRegistration('reply', { commentId: comment.id });
  useRestoredRegistration('comment-like', { commentId: comment.id });
  const targetRef = useContentTarget(`comment-${comment.id}`);
  const [showReplyInput, setShowReplyInput] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [replyError, setReplyError] = useState('');
  const [spoilerShown, setSpoilerShown] = useState(false);
  useEffect(() => { if (restored) { setShowReplyInput(true); setReplyText(restored.draft || ''); } }, [restored]);

  // Optimistic UI state
  const [optimisticLiked, setOptimisticLiked] = useState(null);     // null = sunucudan gelen değeri kullan
  const [optimisticLikeCount, setOptimisticLikeCount] = useState(null);

  const refetchOptions = [{ query: GET_COMMENTS_BY_BOOK_ID, variables: { bookId } }];

  const [deleteComment] = useMutation(DELETE_COMMENT_MUTATION, {
    refetchQueries: refetchOptions
  });

  const [toggleLike] = useMutation(TOGGLE_COMMENT_LIKE_MUTATION);

  const [replyToComment, { loading: replyLoading }] = useMutation(REPLY_TO_COMMENT_MUTATION, {
    refetchQueries: refetchOptions,
    onCompleted: () => {
      setShowReplyInput(false);
      setReplyText("");
    }
  });

  // Handlers
  const handleDelete = () => {
    if (window.confirm("Silmek istediğinize emin misiniz?")) {
      deleteComment({ variables: { id: comment.id } });
    }
  };

  const handleLike = async () => {
    if (!currentUserId) return requestRegistration({ action: 'comment-like', bookId, commentId: comment.id, returnTo: `${pathname}#comment-${comment.id}` });

    const currentlyLiked = optimisticLiked !== null ? optimisticLiked : isLikedFromServer;
    const currentCount = optimisticLikeCount !== null ? optimisticLikeCount : (comment.likedBy?.length || 0);

    // Optimistic: UI'ı anında güncelle
    setOptimisticLiked(!currentlyLiked);
    setOptimisticLikeCount(currentlyLiked ? currentCount - 1 : currentCount + 1);

    try {
      await toggleLike({ variables: { commentId: comment.id } });
    } catch (err) {
      // Hata gelirse geri al
      setOptimisticLiked(currentlyLiked);
      setOptimisticLikeCount(currentCount);
    }
  };

  const handleReplySubmit = async () => {
    if (!currentUserId) return requestRegistration({ action: 'reply', bookId, commentId: comment.id, draft: replyText, returnTo: `${pathname}#comment-${comment.id}` });
    if (!replyText.trim() || replyText.trim() === replyMention) return;
    setReplyError('');
    try {
      await replyToComment({
        variables: { bookId, content: replyText, parentCommentId: comment.id }
      });
    } catch (failure) { setReplyError(failure.message); }
  };

  // Variables
  const author = comment.userId;
  const username = author?.username || "Bilinmeyen";
  const replyMention = author?.username ? `@${author.username}` : '';
  const profilePic = author?.profilePicture;
  const dateStr = comment.date ? new Date(comment.date).toLocaleDateString('tr-TR') : '';
  const isMyComment = currentUserId && author?.id === currentUserId;

  // Sunucudan gelen gerçek değer
  const isLikedFromServer = currentUserId ? (comment.likedBy || []).includes(currentUserId) : false;

  // Optimistic varsa onu, yoksa sunucudan geleni kullan
  const isLiked = optimisticLiked !== null ? optimisticLiked : isLikedFromServer;
  const likeCount = optimisticLikeCount !== null ? optimisticLikeCount : (comment.likedBy?.length || 0);

  return (
    <div id={`comment-${comment.id}`} ref={targetRef} tabIndex={-1} className={`comment-item ${isReply ? 'is-reply' : ''}`}>
      
      {/* Header */}
      <div className="comment-header">
        <div className="user-group">
          <div className="avatar-wrapper">
            {profilePic ? (
              <img 
                src={profilePic} 
                alt={username} 
                className="avatar-image"
                loading="lazy"
                onError={(e) => {
                  e.target.style.display = 'none'; 
                  e.target.parentElement.nextSibling.style.display = 'block'; 
                }}
              />
            ) : (
              <AccountCircle className="avatar-fallback-icon" />
            )}
          </div>
          
          {!profilePic && <AccountCircle className="avatar-fallback-icon" style={{display: 'none'}} />}

          <div className="user-meta">
            <UserProfileLink user={author} className="username">{username}</UserProfileLink>
            <span className="date">{dateStr}</span>
          </div>
        </div>
        
        {isMyComment && (
          <button onClick={handleDelete} className="delete-icon-btn">
            <Delete fontSize="small" />
          </button>
        )}
      </div>

      {/* Content */}
      {/* Sürprizbozan yorum alıntılardaki gibi gizli başlar (yazan kişiye de); tıklayınca açılır, tekrar gizlenebilir. */}
      {comment.isSpoiler && !spoilerShown
        ? <button type="button" className="comment-spoiler-gate" onClick={() => setSpoilerShown(true)}>Sürprizbozan içerik. Göstermek için tıkla.</button>
        : <>
          <Typography variant="body" className="comment-content">
            <MentionText>{comment.content}</MentionText>
          </Typography>
          {comment.isSpoiler && <button type="button" className="comment-spoiler-rehide" onClick={() => setSpoilerShown(false)}>Sürprizbozanı gizle</button>}
        </>}

      <ReviewBadge item={comment} own={isMyComment} />

      {/* Actions */}
      <div className="comment-actions">
        <button onClick={handleLike} className={`action-link ${isLiked ? 'liked' : ''}`}>
          {isLiked ? <Favorite fontSize="inherit"/> : <FavoriteBorder fontSize="inherit"/>}
          <CompactNumber value={likeCount} label="beğeni" />
        </button>

        <button onClick={() => {
          if (!showReplyInput && !replyText.trim()) setReplyText(replyMention ? `${replyMention} ` : '');
          setShowReplyInput(!showReplyInput);
        }} className="action-link">
          <Reply fontSize="inherit"/>
          <span>Yanıtla</span>
        </button>
        <ReportButton type="COMMENT" id={comment.id} ownerId={author?.id} />
      </div>

      {/* Reply Input */}
      {showReplyInput && (
        <div className="reply-form">
          <MentionInput as={Input} name={`reply-${comment.id}`}
            placeholder={`@${username} kullanıcısına yanıt ver...`}
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            className="mb-2"
            autoFocus
          />
          {replyError && <p className="ui-notice ui-notice--error" role="alert">{replyError}</p>}
          <div className="flex justify-end">
            <Button size="small" variant="dark" onClick={handleReplySubmit} isLoading={replyLoading} disabled={!replyText.trim() || replyText.trim() === replyMention}>
              Gönder
            </Button>
          </div>
        </div>
      )}

      {/* Replies (Recursive) */}
      {!isReply && comment.replies && comment.replies.length > 0 && (
        <div className="replies-wrapper">
          {comment.replies.map(reply => (
            <CommentItem 
              key={reply.id} 
              comment={reply} 
              currentUserId={currentUserId} 
              bookId={bookId}
              isReply={true}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default CommentItem;
