import React from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { Button } from '../UI/Button';
import UserProfileLink from '../UI/UserProfileLink';
import { GET_MUTED_HIGHLIGHT_SENDERS, UNMUTE_HIGHLIGHT_SENDER } from '../../graphql/sharedHighlight';
import './SharedHighlight.css';

/** People whose underlines the reader switched off. Shown in privacy settings so the choice can be undone. */
export default function MutedSendersList({ showToast }) {
  const { data, loading, error, refetch } = useQuery(GET_MUTED_HIGHLIGHT_SENDERS, { fetchPolicy: 'cache-and-network' });
  const [unmute, { loading: working }] = useMutation(UNMUTE_HIGHLIGHT_SENDER);
  const people = data?.getMutedHighlightSenders || [];

  async function restore(person) {
    try { await unmute({ variables: { userId: person.id } }); await refetch(); showToast?.('Bu kişinin çizgileri yeniden görünecek.', 'success'); }
    catch (failure) { showToast?.(failure.message, 'error'); }
  }

  return <div className="settings-group muted-senders">
    <span className="settings-group-label">Çizgilerini gizlediklerin</span>
    <p className="settings-row-sublabel">Sessize aldığın kişilerin senin için çizdiği satırlar kitapta görünmez. Onlara haber verilmez.</p>
    {loading && !data && <p className="settings-row-sublabel" role="status">Yükleniyor…</p>}
    {error && !data && <p role="alert">Liste yüklenemedi.</p>}
    {data && !people.length && <p className="settings-row-sublabel">Kimsenin çizgilerini gizlemedin.</p>}
    <ul className="muted-senders__list">
      {people.map(person => {
        const name = person.username === 'silinmiş-hesap' ? 'Silinmiş hesap' : person.fullName || person.username;
        return <li key={person.id}>
          {person.username === 'silinmiş-hesap' ? <span>{name}</span> : <UserProfileLink user={person}>{name}</UserProfileLink>}
          <Button variant="outline" size="small" disabled={working} aria-label={`${name} için çizgileri yeniden göster`} onClick={() => restore(person)}>Yeniden göster</Button>
        </li>;
      })}
    </ul>
  </div>;
}
