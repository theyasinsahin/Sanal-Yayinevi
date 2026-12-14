import React, { useId, useState } from 'react';
import { useMutation } from '@apollo/client';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../UI/Button';
import { BLOCK_USER, UNBLOCK_USER } from '../../graphql/userBlock';
import './Block.css';

/** "Engelle" on someone else's profile. Blocking asks once, in place; unblocking is immediate. */
export default function BlockButton({ userId, name, blocked, onChange, showToast }) {
  const { user } = useAuth() || {};
  const noteId = useId();
  const [asking, setAsking] = useState(false);
  const [block, { loading: blocking }] = useMutation(BLOCK_USER);
  const [unblock, { loading: unblocking }] = useMutation(UNBLOCK_USER);
  if (!user || String(user.id) === String(userId)) return null;
  const busy = blocking || unblocking;

  async function run(operation, done) {
    try {
      const { data } = await operation({ variables: { userId } });
      setAsking(false);
      showToast?.((data.blockUser || data.unblockUser).message, 'success');
      await onChange?.();
    } catch (error) { showToast?.(error.message || done, 'error'); }
  }

  if (blocked) return <div className="block-control">
    <p className="block-control__state" role="status">Bu kullanıcıyı engelledin.</p>
    <Button variant="outline" size="small" isLoading={unblocking} disabled={busy} onClick={() => run(unblock, 'Engel kaldırılamadı.')}>Engeli kaldır</Button>
  </div>;
  if (!asking) return <div className="block-control">
    <Button variant="ghost" size="small" className="block-control__open" onClick={() => setAsking(true)}>Kullanıcıyı engelle</Button>
  </div>;
  return <div className="block-control block-control--asking" role="group" aria-label={`${name} engellensin mi?`} aria-describedby={noteId}>
    <p id={noteId} className="block-control__note">
      {name} engellenirse seni arkadaşlarına özel paylaşımlar için seçemez ve ondan gelen paylaşımları görmezsin. İstediğin zaman geri alabilirsin.
    </p>
    <div className="block-control__actions">
      <Button variant="danger" size="small" isLoading={blocking} disabled={busy} onClick={() => run(block, 'Kullanıcı engellenemedi.')}>Engelle</Button>
      <Button variant="outline" size="small" disabled={busy} onClick={() => setAsking(false)}>Vazgeç</Button>
    </div>
  </div>;
}
