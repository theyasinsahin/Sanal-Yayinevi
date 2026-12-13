import React, { useEffect, useRef, useState } from 'react';
import { useApolloClient, useMutation } from '@apollo/client';
import { Button } from '../UI/Button';
import UserProfileLink from '../UI/UserProfileLink';
import BlockButton from '../Block/BlockButton';
import { DELETE_SHARED_HIGHLIGHT, HIDE_SHARED_HIGHLIGHT, MUTE_HIGHLIGHT_SENDER } from '../../graphql/sharedHighlight';
import './SharedHighlight.css';

const nameOf = person => person?.fullName || person?.username || 'Bir okur';
const shorten = text => (text.length > 90 ? `${text.slice(0, 90)}…` : text);

/**
 * Opens on an underlined line: says who drew it and lets the reader hide it, mute that person or block them.
 * `items` is [{ line, changed }]; `changed` marks lines whose text no longer exists in the chapter.
 */
export default function FriendLineBubble({ items, position, onClose, onChanged }) {
  const root = useRef(null);
  const client = useApolloClient();
  const [error, setError] = useState('');
  const refresh = { refetchQueries: ['GetSharedHighlights'] };
  const [hide, hiding] = useMutation(HIDE_SHARED_HIGHLIGHT, refresh);
  const [mute, muting] = useMutation(MUTE_HIGHLIGHT_SENDER, refresh);
  const [remove, removing] = useMutation(DELETE_SHARED_HIGHLIGHT, refresh);
  const busy = hiding.loading || muting.loading || removing.loading;

  useEffect(() => {
    root.current?.focus();
    const escape = event => { if (event.key === 'Escape') { event.stopPropagation(); onClose(); } };
    const outside = event => { if (!root.current?.contains(event.target) && !event.target.closest?.('mark[data-friend-line]')) onClose(); };
    document.addEventListener('keydown', escape);
    document.addEventListener('mousedown', outside);
    return () => { document.removeEventListener('keydown', escape); document.removeEventListener('mousedown', outside); };
  }, [onClose]);

  async function act(operation, variables) {
    setError('');
    try { await operation({ variables }); onChanged?.(); onClose(); } catch (failure) { setError(failure.message); }
  }

  return <div ref={root} className="friend-line-bubble" role="dialog" aria-label="Arkadaş çizgisi" tabIndex={-1} style={{ top: position.top, left: position.left }}>
    {items.map(({ line, changed }) => {
      const name = nameOf(line.owner);
      return <section key={line.id} className="friend-line-item">
        {line.mine
          ? <p><strong>Bu satırı sen çizdin.</strong>{line.recipients.length > 0 && <> Görenler: {line.recipients.map(nameOf).join(', ')}.</>}</p>
          : <p><UserProfileLink user={line.owner}>{name}</UserProfileLink> bu satırın altını çizdi.</p>}
        {changed && <>
          <blockquote className="friend-line-old">{shorten(line.anchor.text)}</blockquote>
          <p className="friend-line-muted">Yazar bu satırı değiştirmiş. Çizgi artık gösterilemiyor.</p>
        </>}
        <div className="friend-line-actions">
          {line.mine
            ? <Button variant="outline" size="small" disabled={busy} onClick={() => act(remove, { id: line.id })}>Çizgiyi sil</Button>
            : <>
              <Button variant="outline" size="small" disabled={busy} onClick={() => act(hide, { id: line.id })}>Bu çizgiyi gizle</Button>
              <Button variant="outline" size="small" disabled={busy} aria-label={`${name} kişisinin çizgilerini sessize al`} onClick={() => act(mute, { userId: line.owner.id })}>Sessize al</Button>
              <BlockButton userId={line.owner.id} name={name} blocked={false} onChange={async () => { await client.refetchQueries({ include: ['GetSharedHighlights'] }); onChanged?.(); onClose(); }} />
            </>}
        </div>
      </section>;
    })}
    {error && <p role="alert" className="friend-line-error">{error}</p>}
  </div>;
}
