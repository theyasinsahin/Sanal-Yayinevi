import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Person, Close } from '@mui/icons-material';
import { profilePath } from '../../utils/publicPaths';
import RemoveFollowerButton from '../../components/Follow/RemoveFollowerButton';

/**
 * Takipçi / takip edilen listesi. Gerçek bir iletişim kutusu: Esc ve dış tıklama kapatır,
 * odak açılışta kapat düğmesine gelir ve kapanınca açan düğmeye döner.
 */
export default function FollowDialog({ type, users, canRemove, onClose, onUpdate, showToast }) {
  const closeRef = useRef(null);
  const title = type === 'followers' ? 'Takipçiler' : 'Takip Edilenler';
  // canRemove is true only on one's own profile.
  const empty = type === 'followers'
    ? (canRemove ? 'Henüz takipçin yok. Yazdıkça ve paylaştıkça seni takip edenler burada görünür.' : 'Henüz takipçisi yok.')
    : (canRemove ? 'Henüz kimseyi takip etmiyorsun. Sevdiğin yazarların profilinden onları takip edebilirsin.' : 'Henüz kimseyi takip etmiyor.');

  useEffect(() => {
    const opener = document.activeElement;
    closeRef.current?.focus();
    const onKey = event => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (opener && typeof opener.focus === 'function') opener.focus();
    };
  }, [onClose]);

  return <div className="follow-dialog-overlay" onClick={onClose}>
    <div className="follow-dialog" role="dialog" aria-modal="true" aria-labelledby="follow-dialog-title" onClick={event => event.stopPropagation()}>
      <header className="follow-dialog-header">
        <h2 id="follow-dialog-title">{title}</h2>
        <button ref={closeRef} type="button" className="follow-dialog-close" onClick={onClose} aria-label="Kapat"><Close fontSize="small" /></button>
      </header>
      {(!users || users.length === 0)
        ? <p className="follow-dialog-empty">{empty}</p>
        : <ul className="follow-dialog-list">
          {users.map(entry => {
            const user = typeof entry === 'object' ? entry : { id: entry };
            const name = user.fullName || 'Kullanıcı';
            const handle = user.username || user.id;
            return <li key={user.id} className="follow-dialog-item">
              <Link to={profilePath(user)} className="follow-dialog-link" onClick={onClose}>
                <span className="follow-dialog-avatar" aria-hidden="true">
                  {user.profilePicture ? <img src={user.profilePicture} alt="" referrerPolicy="no-referrer" /> : <Person fontSize="small" />}
                </span>
                <span className="follow-dialog-name">{name}</span>
                <span className="follow-dialog-handle">@{handle}</span>
              </Link>
              {canRemove && type === 'followers' && <RemoveFollowerButton followerId={user.id} username={handle} onUpdate={onUpdate} showToast={showToast} />}
            </li>;
          })}
        </ul>}
    </div>
  </div>;
}
