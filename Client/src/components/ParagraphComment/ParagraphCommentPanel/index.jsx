import { useLocation } from 'react-router-dom';
import CompactNumber from '../../UI/CompactNumber';
import UserProfileLink from '../../UI/UserProfileLink';
import MentionInput from '../../Mentions/MentionInput';
import MentionText from '../../Mentions/MentionText';
import useContentTarget from '../../../hooks/useContentTarget';
// src/components/ParagraphComment/ParagraphCommentPanel/index.jsx
import React, { useEffect, useState } from 'react';
import { useRegistration, useRestoredRegistration } from '../../../hooks/useRegistration';
import { useQuery, useMutation } from '@apollo/client';
import { Send, Delete, Person, Close } from '@mui/icons-material';
import { GET_PARAGRAPH_COMMENTS } from '../../../graphql/queries/paragraphComment';
import { 
  ADD_PARAGRAPH_COMMENT, 
  DELETE_PARAGRAPH_COMMENT 
} from '../../../graphql/mutations/paragraphComment';
import { useAuth } from '../../../context/AuthContext';
import PersonPicker from '../../People/PersonPicker';
import ReportButton from '../../Moderation/ReportButton';
import ReviewBadge from '../../Moderation/ReviewBadge';
import './ParagraphCommentPanel.css';

function CommentContent({ comment }) {
  const targetRef = useContentTarget(`paragraph-comment-${comment.id}`);
  const [revealed, setRevealed] = useState(false);
  const hidden = comment.isSpoiler && !revealed;
  return <p id={`paragraph-comment-${comment.id}`} ref={targetRef} tabIndex={-1} className="pcpanel-comment-content">
    {hidden
      ? <button type="button" className="pcpanel-spoiler-gate" onClick={() => setRevealed(true)}>Sürprizbozan içerik. Göstermek için tıkla.</button>
      : <><MentionText>{comment.content}</MentionText>{comment.isSpoiler && <button type="button" className="pcpanel-spoiler-rehide" onClick={() => setRevealed(false)}>Sürprizbozanı gizle</button>}</>}
  </p>;
}

/** Who can see a private comment, from the reader's point of view. */
function PrivateNote({ comment, own }) {
  if (comment.visibility !== 'PRIVATE') return null;
  const names = (comment.visibleTo || []).map(person => person.fullName || person.username);
  return <p className="pcpanel-private-note">
    <span className="pcpanel-tag">Özel</span>
    {own ? (names.length ? ` Görenler: ${names.join(', ')}.` : ' Yalnız sen görüyorsun.') : ' Seninle paylaşıldı.'}
  </p>;
}

const ParagraphCommentPanel = ({ bookId, chapterId, paragraphIndex, onClose, onCommentAdded }) => {
  const { user } = useAuth();
  const [content, setContent] = useState('');
  // The choice stays for the next comment, so a private reader does not slip into public by accident.
  const [visibility, setVisibility] = useState('PUBLIC');
  const [picked, setPicked] = useState([]);
  const [spoiler, setSpoiler] = useState(false);
  const [error, setError] = useState('');
  const requestRegistration = useRegistration();
  const { pathname } = useLocation();
  const restored = useRestoredRegistration('paragraph-comment', { chapterId, paragraphIndex });
  useEffect(() => { if (restored) setContent(restored.draft || ''); }, [restored]);

  const { data, loading, refetch } = useQuery(GET_PARAGRAPH_COMMENTS, {
    variables: { chapterId, paragraphIndex },
  });

  const [addComment, { loading: adding }] = useMutation(ADD_PARAGRAPH_COMMENT);
  const [deleteComment] = useMutation(DELETE_PARAGRAPH_COMMENT);

  const comments = data?.getParagraphComments || [];

  const handleAdd = async () => {
    if (!user) return requestRegistration({ action: 'paragraph-comment', bookId, chapterId, paragraphIndex, draft: content,
      returnTo: `${pathname}?chapter=${chapterId}&paragraph=${paragraphIndex}` });
    if (!content.trim()) return;
    setError('');
    try {
      await addComment({
        variables: { bookId, chapterId, paragraphIndex, content: content.trim(),
          ...(visibility === 'PRIVATE' ? { visibility, recipientIds: picked.map(person => person.id) } : {}),
          ...(spoiler ? { isSpoiler: true } : {}) },
      });
    } catch (failure) { setError(failure.message); return; }
    setContent(''); setSpoiler(false);
    refetch();
    onCommentAdded?.();
  };

  const handleDelete = async (id) => {
    await deleteComment({ variables: { id } });
    refetch();
    onCommentAdded?.();
  };

  const timeAgo = (dateStr) => {
    const diff = Date.now() - new Date(Number(dateStr)).getTime();
    const mins = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);
    if (mins < 1) return 'Az önce';
    if (mins < 60) return `${mins}dk`;
    if (hours < 24) return `${hours}sa`;
    return `${days}g`;
  };

  return (
    <div className="pcpanel" onTouchEnd={(e) => e.stopPropagation()}>
      <div className="pcpanel-header">
        <span className="pcpanel-title">
          Paragraf Yorumları
          {comments.length > 0 && (
            <CompactNumber className="pcpanel-count" value={comments.length} />
          )}
        </span>
        <button className="pcpanel-close" aria-label="Yorumları kapat" onClick={onClose}>
          <Close fontSize="small" />
        </button>
      </div>

      <div className="pcpanel-comments">
        {loading ? (
          <div className="pcpanel-loading">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="pcpanel-skeleton" />
            ))}
          </div>
        ) : comments.length === 0 ? (
          <div className="pcpanel-empty">
            <span>💬</span>
            <p>Henüz yorum yok. İlk yorumu sen yap!</p>
          </div>
        ) : (
          comments.map(comment => (
            <div key={comment.id} className="pcpanel-comment">
              <div className="pcpanel-comment-header">
                {comment.user?.profilePicture ? (
                  <img 
                    src={comment.user.profilePicture} 
                    alt="" 
                    className="pcpanel-avatar" 
                  />
                ) : (
                  <div className="pcpanel-avatar-placeholder">
                    <Person fontSize="inherit" />
                  </div>
                )}
                <div className="pcpanel-comment-meta">
                  <UserProfileLink user={comment.user} className="pcpanel-username">@{comment.user?.username}</UserProfileLink>
                  <span className="pcpanel-time">{timeAgo(comment.createdAt)}</span>
                </div>
                {user?.id === comment.user?.id && (
                  <button 
                    className="pcpanel-delete"
                    aria-label="Yorumu sil"
                    onClick={() => handleDelete(comment.id)}
                  >
                    <Delete fontSize="inherit" />
                  </button>
                )}
                <ReportButton type="PARAGRAPH_COMMENT" id={comment.id} ownerId={comment.user?.id} iconOnly label="Yorumu şikayet et" />
              </div>
              <CommentContent comment={comment} />
              <ReviewBadge item={comment} own={user?.id === comment.user?.id} />
              <PrivateNote comment={comment} own={user?.id === comment.user?.id} />
            </div>
          ))
        )}
      </div>

      <div className="pcpanel-input-area">
        {(
          <>
            {user && <fieldset className="pcpanel-visibility">
              <legend>Yorumu kimler görsün?</legend>
              <label><input type="radio" name={`pcpanel-visibility-${paragraphIndex}`} checked={visibility === 'PUBLIC'} onChange={() => setVisibility('PUBLIC')} /> Herkes</label>
              <label><input type="radio" name={`pcpanel-visibility-${paragraphIndex}`} checked={visibility === 'PRIVATE'} onChange={() => setVisibility('PRIVATE')} /> Özel (ben ve seçtiklerim)</label>
            </fieldset>}
            {user && visibility === 'PRIVATE' && <>
              <PersonPicker value={picked} onChange={setPicked} label="Kimlerle paylaşılsın?" disabled={adding} />
              <p className="pcpanel-hint">Kimseyi seçmezsen yorumu yalnız sen görürsün.</p>
            </>}
            <MentionInput
              className="pcpanel-input"
              placeholder="Yorumunuzu yazın..."
              value={content}
              onChange={(e) => setContent(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) handleAdd();
              }}
              rows={3}
            />
            {user && <label className="pcpanel-spoiler"><input type="checkbox" checked={spoiler} onChange={event => setSpoiler(event.target.checked)} /> Yorumum sürprizbozan içeriyor</label>}
            {error && <p className="pcpanel-error" role="alert">{error}</p>}
            <button
              className="pcpanel-send"
              onClick={handleAdd}
              disabled={adding || !content.trim()}
            >
              <Send fontSize="small" />
              {adding ? 'Gönderiliyor...' : 'Gönder'}
            </button>
          </>
        )}
      </div>
    </div>
  );
};

export default ParagraphCommentPanel;
