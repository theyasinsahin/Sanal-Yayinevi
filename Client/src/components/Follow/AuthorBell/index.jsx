import React, { useEffect, useId, useRef, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { Notifications, NotificationsOutlined } from '@mui/icons-material';
import { useAuth } from '../../../context/AuthContext';
import { useRegistration, useRestoredRegistration } from '../../../hooks/useRegistration';
import { MY_AUTHOR_SUBSCRIPTION, MY_AUTHOR_SUBSCRIPTIONS, SUBSCRIBE_TO_AUTHOR } from '../../../graphql/authorSubscription';
import AuthorBellEditor from './AuthorBellEditor';
import './AuthorBell.css';

/**
 * The bell on an author's profile: notifications about new books, chapters, campaigns and open rooms
 * without following (following needs the author's approval). Opens a small panel to choose events.
 */
export default function AuthorBell({ authorId, authorName, showToast }) {
  const { user } = useAuth();
  const requestRegistration = useRegistration();
  const restored = useRestoredRegistration('bell', { authorId });
  const panelId = useId();
  const root = useRef(null);
  const button = useRef(null);
  const [open, setOpen] = useState(false);
  const [subscribing, setSubscribing] = useState(false);
  const { data } = useQuery(MY_AUTHOR_SUBSCRIPTION, { variables: { authorId }, skip: !user || !authorId });
  const [subscribe] = useMutation(SUBSCRIBE_TO_AUTHOR, {
    refetchQueries: [{ query: MY_AUTHOR_SUBSCRIPTION, variables: { authorId } }, { query: MY_AUTHOR_SUBSCRIPTIONS }], awaitRefetchQueries: true,
  });
  const subscription = data?.myAuthorSubscription || null;

  useEffect(() => { if (restored) button.current?.focus(); }, [restored]);
  useEffect(() => {
    if (!open) return undefined;
    const outside = event => { if (!root.current?.contains(event.target)) setOpen(false); };
    // Only an Escape pressed inside the bell (or with nothing focused) closes it; one typed elsewhere belongs to that page.
    const escape = event => {
      if (event.key !== 'Escape') return;
      if (!root.current?.contains(event.target) && event.target !== document.body) return;
      setOpen(false); button.current?.focus();
    };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);

  if (user && String(user.id) === String(authorId)) return null;

  const click = async () => {
    if (!user) { requestRegistration({ action: 'bell', authorId }); return; }
    if (subscription) { setOpen(value => !value); return; }
    if (subscribing) return;
    setSubscribing(true);
    try {
      await subscribe({ variables: { authorId } });
      setOpen(true);
      showToast?.(`${authorName || 'Yazar'} için zil açıldı. Seçimlerini aşağıdan değiştirebilirsin.`, 'success');
    } catch (error) { showToast?.(error.message || 'Zil açılamadı.', 'error'); }
    finally { setSubscribing(false); }
  };

  return <div className="author-bell" ref={root}>
    <button ref={button} type="button" className={`author-bell-button${subscription ? ' is-on' : ''}`} onClick={click} disabled={subscribing}
      aria-expanded={subscription ? open : undefined} aria-controls={subscription ? panelId : undefined}
      title={subscription ? 'Zil ayarlarını aç' : 'Takip etmeden yeni kitap, bölüm ve etkinliklerden haberdar ol'}>
      {subscription ? <Notifications fontSize="small" aria-hidden="true" /> : <NotificationsOutlined fontSize="small" aria-hidden="true" />}
      <span>{subscription ? 'Zil açık' : 'Zili aç'}</span>
    </button>
    {open && subscription && <div id={panelId} className="author-bell-panel" role="group" aria-label={`${authorName || 'Yazar'} zil ayarları`}>
      <AuthorBellEditor subscription={subscription} authorName={authorName} onError={message => showToast?.(message, 'error')}
        onRemoved={() => { setOpen(false); showToast?.('Zil kapatıldı.', 'success'); }} />
    </div>}
  </div>;
}
