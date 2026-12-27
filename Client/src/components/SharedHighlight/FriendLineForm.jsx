import React, { useEffect, useState } from 'react';
import { useMutation } from '@apollo/client';
import { Check } from '@mui/icons-material';
import PersonPicker from '../People/PersonPicker';
import EntitlementCard from '../Packages/EntitlementCard';
import useEntitlement from '../../hooks/useEntitlement';
import { lockedBy } from '../../utils/packages';
import { CREATE_SHARED_HIGHLIGHT } from '../../graphql/sharedHighlight';

/** The "Arkadaşa çiz" half of the selection window: pick up to ten followed people and underline the line for them, or keep it. */
export default function FriendLineForm({ chapterId, line, picked, onPick, onDone }) {
  const [error, setError] = useState('');
  // null until the line is drawn, then the number of people who see it.
  const [sharedWith, setSharedWith] = useState(null);
  const [locked, setLocked] = useState(null);
  const underline = useEntitlement('READER_UNDERLINE'), notebook = useEntitlement('READER_QUOTE_NOTEBOOK');
  const [create, { loading }] = useMutation(CREATE_SHARED_HIGHLIGHT, { refetchQueries: ['GetSharedHighlights'] });
  useEffect(() => { setError(''); }, [line]);

  if (sharedWith !== null) return <div className="quote-popup-saved" role="status"><Check fontSize="small" />{sharedWith ? `Satır ${sharedWith} kişiyle paylaşıldı.` : 'Satırın altını kendin için çizdin.'}</div>;
  if (!underline || locked) return <EntitlementCard entitlement={locked?.entitlement || 'READER_UNDERLINE'} plans={locked?.plans}>
    <p>Arkadaşlarının seninle paylaştığı satırları paketin olmadan da görürsün.</p>
  </EntitlementCard>;
  if (!line || line.problem) return <p role="alert">{line?.problem || 'Çizilecek bir satır seçilemedi.'}</p>;

  async function submit(people) {
    setError('');
    try {
      const { data } = await create({ variables: { chapterId, anchor: line.anchor, recipientIds: people.map(person => person.id) } });
      setSharedWith(data.createSharedHighlight.recipients.length);
      onDone?.();
    } catch (failure) { const lock = lockedBy(failure); if (lock) setLocked(lock); else setError(failure.message); }
  }

  return <>
    <blockquote className="quote-selection-preview" id="reader-line-selection">{line.anchor.text}</blockquote>
    <p className="friend-line-note">Seçtiğin kişiler bu satırın altının çizildiğini kitabı okurken görür. Onlara bildirim gitmez.</p>
    <PersonPicker value={picked} onChange={onPick} label="Kimler görsün?" disabled={loading} />
    {error && <p role="alert">{error}</p>}
    <button type="button" className="quote-popup-btn primary full" disabled={loading || !picked.length} onClick={() => submit(picked)}>
      {loading ? 'Paylaşılıyor…' : 'Çiz ve paylaş'}
    </button>
    {notebook && !picked.length && <button type="button" className="quote-popup-btn full" disabled={loading} onClick={() => submit([])}>Yalnız kendime çiz</button>}
  </>;
}
