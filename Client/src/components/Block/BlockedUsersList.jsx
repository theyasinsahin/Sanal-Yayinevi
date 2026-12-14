import React from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@apollo/client';
import { Button } from '../UI/Button';
import { GET_BLOCKED_USERS, UNBLOCK_USER } from '../../graphql/userBlock';
import { profilePath } from '../../utils/publicPaths';
import './Block.css';

const PAGE = 20;

/** The people the member has blocked, with a way back (privacy settings). */
export default function BlockedUsersList({ showToast }) {
  const { data, loading, error, fetchMore, refetch } = useQuery(GET_BLOCKED_USERS, { variables: { limit: PAGE, offset: 0 }, fetchPolicy: 'cache-and-network' });
  const [unblock, { loading: working }] = useMutation(UNBLOCK_USER);
  const page = data?.getBlockedUsers;
  async function remove(person) {
    try { await unblock({ variables: { userId: person.id } }); await refetch(); showToast?.('Engel kaldırıldı.', 'success'); }
    catch (failure) { showToast?.(failure.message || 'Engel kaldırılamadı.', 'error'); }
  }
  return <div className="settings-group blocked-users">
    <span className="settings-group-label">Engellenenler</span>
    <p className="settings-row-sublabel">Engellediğin kişiler seni özel paylaşımlar için seçemez ve onlardan gelen paylaşımları görmezsin.</p>
    {loading && !page && <p role="status">Liste yükleniyor…</p>}
    {error && !page && <p role="alert">Engellenenler yüklenemedi. <Button variant="link" onClick={() => refetch().catch(() => {})}>Tekrar dene</Button></p>}
    {page && page.items.length === 0 && <p className="settings-row-sublabel">Kimseyi engellemedin.</p>}
    {page?.items.length > 0 && <ul className="blocked-users__list">
      {page.items.map(person => <li key={person.id} className="blocked-users__item">
        <span className="blocked-users__who">
          {person.username === 'silinmiş-hesap' ? <span>Silinmiş hesap</span> : <Link to={profilePath(person)} className="ui-text-link">{person.fullName || person.username}</Link>}
          <small>@{person.username} · {new Date(person.blockedAt).toLocaleDateString('tr-TR')}</small>
        </span>
        <Button variant="outline" size="small" disabled={working} aria-label={`${person.fullName || person.username} için engeli kaldır`} onClick={() => remove(person)}>Engeli kaldır</Button>
      </li>)}
    </ul>}
    {page && page.items.length < page.total && <Button variant="outline" size="small" onClick={() => fetchMore({ variables: { offset: page.items.length }, updateQuery: (previous, { fetchMoreResult }) => ({
      getBlockedUsers: { ...fetchMoreResult.getBlockedUsers, items: [...previous.getBlockedUsers.items, ...fetchMoreResult.getBlockedUsers.items] } }) })}>Daha fazla göster</Button>}
  </div>;
}
