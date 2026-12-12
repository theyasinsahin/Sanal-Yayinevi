import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@apollo/client';
import { MY_AUTHOR_SUBSCRIPTIONS } from '../../../graphql/authorSubscription';
import { profilePath } from '../../../utils/publicPaths';
import AuthorBellEditor from './AuthorBellEditor';
import './AuthorBell.css';

const summary = subscription => {
  const parts = [];
  if (subscription.newBook) parts.push('yeni kitap');
  if (subscription.newChapter === 'ALL') parts.push('tüm kitaplarında yeni bölüm');
  else if (subscription.newChapter === 'SELECTED') parts.push(`${subscription.chapterBookIds.length} kitapta yeni bölüm`);
  if (subscription.campaign) parts.push('basım kampanyası');
  if (subscription.publicRoom) parts.push('açık oda');
  return parts.length ? parts.join(' · ') : 'Hiçbir olay seçili değil';
};

/** The authors the reader has rung the bell for, each with its own choices (notification settings). */
export default function AuthorBellList({ showToast }) {
  const { data, loading, error } = useQuery(MY_AUTHOR_SUBSCRIPTIONS, { fetchPolicy: 'cache-and-network' });
  const [openId, setOpenId] = useState(null);
  const subscriptions = data?.myAuthorSubscriptions || [];

  return <div className="settings-group author-bell-list">
    <span className="settings-group-label">Yazar ziller</span>
    <p className="settings-row-sublabel">Takip etmeden haberdar olmak istediğin yazarlar. Bir yazarın profilindeki "Zili aç" düğmesiyle eklenir.</p>
    {loading && !data && <p role="status">Ziller yükleniyor…</p>}
    {error && !data && <p role="alert">Yazar ziller yüklenemedi.</p>}
    {data && !subscriptions.length && <p className="settings-row-sublabel">Henüz hiçbir yazarın zilini açmadın.</p>}
    <ul className="author-bell-rows">
      {subscriptions.map(subscription => {
        const name = subscription.author?.fullName || subscription.author?.username || 'Yazar';
        const open = openId === subscription.id;
        return <li key={subscription.id} className="author-bell-row">
          <div className="author-bell-row__head">
            <div>
              {subscription.author ? <Link to={profilePath(subscription.author)} className="ui-text-link">{name}</Link> : name}
              <p className="settings-row-sublabel">{summary(subscription)}</p>
            </div>
            <button type="button" className="ui-text-link" aria-expanded={open} aria-label={`${name} zil ayarlarını ${open ? 'kapat' : 'düzenle'}`}
              onClick={() => setOpenId(open ? null : subscription.id)}>{open ? 'Kapat' : 'Düzenle'}</button>
          </div>
          {open && <AuthorBellEditor subscription={subscription} authorName={name} onError={message => showToast?.(message, 'error')}
            onRemoved={() => { setOpenId(null); showToast?.('Zil kapatıldı.', 'success'); }} />}
        </li>;
      })}
    </ul>
  </div>;
}
