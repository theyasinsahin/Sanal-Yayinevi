import React, { useEffect, useState } from 'react';
import { useMutation } from '@apollo/client';
import { Check } from '@mui/icons-material';
import PersonPicker from '../People/PersonPicker';
import { CREATE_SHARED_HIGHLIGHT } from '../../graphql/sharedHighlight';

/** The "Arkadaşa çiz" half of the selection window: pick up to ten followed people and underline the line for them. */
export default function FriendLineForm({ chapterId, line, picked, onPick, onDone }) {
  const [error, setError] = useState('');
  const [sharedWith, setSharedWith] = useState(0);
  const [create, { loading }] = useMutation(CREATE_SHARED_HIGHLIGHT, { refetchQueries: ['GetSharedHighlights'] });
  useEffect(() => { setError(''); }, [line]);

  if (sharedWith) return <div className="quote-popup-saved" role="status"><Check fontSize="small" />Satır {sharedWith} kişiyle paylaşıldı.</div>;
  if (!line || line.problem) return <p role="alert">{line?.problem || 'Çizilecek bir satır seçilemedi.'}</p>;

  async function submit() {
    setError('');
    try {
      const { data } = await create({ variables: { chapterId, anchor: line.anchor, recipientIds: picked.map(person => person.id) } });
      setSharedWith(data.createSharedHighlight.recipients.length);
      onDone?.();
    } catch (failure) { setError(failure.message); }
  }

  return <>
    <blockquote className="quote-selection-preview" id="reader-line-selection">{line.anchor.text}</blockquote>
    <p className="friend-line-note">Seçtiğin kişiler bu satırın altının çizildiğini kitabı okurken görür. Onlara bildirim gitmez.</p>
    <PersonPicker value={picked} onChange={onPick} label="Kimler görsün?" disabled={loading} />
    {error && <p role="alert">{error}</p>}
    <button type="button" className="quote-popup-btn primary full" disabled={loading || !picked.length} onClick={submit}>
      {loading ? 'Paylaşılıyor…' : 'Çiz ve paylaş'}
    </button>
  </>;
}
