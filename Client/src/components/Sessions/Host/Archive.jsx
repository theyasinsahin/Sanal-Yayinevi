import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@apollo/client';
import { SESSION_ARCHIVE } from '../../../graphql/sessionHost';
import { lockedBy } from '../../../utils/packages';
import { sessionPath } from '../../../utils/publicPaths';
import EntitlementCard from '../../Packages/EntitlementCard';
import { Button } from '../../UI/Button';
import './RoomPanels.css';

/** The closed rooms of the member, with their notes. */
export default function Archive() {
  const [page, setPage] = useState(1);
  const { data, loading, error } = useQuery(SESSION_ARCHIVE, { variables: { page }, fetchPolicy: 'cache-and-network' });
  const lock = lockedBy(error), archive = data?.sessionArchive;
  if (lock) return <EntitlementCard {...lock}><p>Kapattığın odaların yazıları ve notları burada durur.</p></EntitlementCard>;
  return <section className="room-section room-upcoming" aria-label="Kapanan odalarım"><h2>Kapanan odalarım</h2>
    {error && <p role="alert" className="ui-notice ui-notice--error">{error.message}</p>}
    {loading && !archive && <p role="status">Arşiv yükleniyor…</p>}
    {archive?.total === 0 && <p className="room-note">Kapattığın bir oda yok.</p>}
    <ul className="room-list">{archive?.items.map(item => <li key={item.session.id}><div><Link to={sessionPath(item.session)}>{item.session.title}</Link><p>{new Date(item.closedAt).toLocaleDateString('tr-TR')} tarihinde kapandı · {item.messages} yazı · {item.noteCount} not · {item.eventCount} oturum</p></div></li>)}</ul>
    {archive?.totalPages > 1 && <div className="room-actions"><Button size="small" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Önceki</Button><span>{page} / {archive.totalPages}</span><Button size="small" variant="outline" disabled={page >= archive.totalPages} onClick={() => setPage(page + 1)}>Sonraki</Button></div>}
  </section>;
}
