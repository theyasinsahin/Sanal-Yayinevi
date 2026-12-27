import React from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { Link } from 'react-router-dom';
import { ThumbUp, ThumbUpOutlined } from '@mui/icons-material';
import { MainLayout } from '../../components/Layout/MainLayout';
import { Container } from '../../components/UI/Container';
import { PageMasthead } from '../../components/UI/PageMasthead';
import Feedback from '../../components/UI/Feedback';
import { Button } from '../../components/UI/Button';
import { ROADMAP, VOTE_ROADMAP_ITEM } from '../../graphql/bundle';
import { errorCode } from '../../utils/packages';
import { registrationUrl } from '../../utils/registrationIntent';
import './Roadmap.css';

const GROUPS = [['PLANNED', 'Sırada ne olsun?'], ['BUILDING', 'Üzerinde çalışıyoruz'], ['DONE', 'Tamamlandı']];

function Item({ item, canVote }) {
  const [vote, { loading, error }] = useMutation(VOTE_ROADMAP_ITEM);
  const change = () => vote({ variables: { id: item.id, voted: !item.voted } }).catch(() => {});
  // A vote can be taken back at any time; only a planned item takes a new one.
  const open = item.voted || (canVote && item.status === 'PLANNED');
  return <li className="roadmap-item">
    <div><h3>{item.title}</h3>{item.description && <p>{item.description}</p>}<Feedback error={error} /></div>
    <div className="roadmap-votes"><span><strong>{item.votes}</strong> oy</span>
      {open && <Button size="small" variant={item.voted ? 'primary' : 'outline'} isLoading={loading} aria-label={item.voted ? `${item.title}: oyumu geri al` : `${item.title}: oy ver`}
        icon={item.voted ? <ThumbUp fontSize="small" /> : <ThumbUpOutlined fontSize="small" />} onClick={change}>{item.voted ? 'Oy verdin' : 'Oy ver'}</Button>}</div>
  </li>;
}

/** What Betik may build next. Everybody reads it, every member votes. */
export default function RoadmapPage() {
  const { data, loading, error } = useQuery(ROADMAP, { fetchPolicy: 'cache-and-network' });
  const { canVote, items = [] } = data?.roadmap || {}, early = data?.earlyAccess || [], closed = errorCode(error) === 'FEATURE_DISABLED';
  return <MainLayout><div className="roadmap-page"><Container maxWidth="4xl">
    <PageMasthead eyebrow="Yol haritası" title={<>Sırada <em>ne</em> var?</>} description="Betik’e eklemeyi düşündüklerimiz. Oylar sırayı belirlerken bize yol gösterir, tarih ya da söz değildir." />
    {loading && !data && <p role="status">Yol haritası yükleniyor…</p>}
    {closed && <p className="ui-notice" role="status">Yol haritası henüz açık değil.</p>}
    <Feedback error={error && !closed && 'Yol haritası yüklenemedi. Sayfayı yenileyip yeniden dene.'} />
    {data && <>
      {!canVote && items.length > 0 && <p className="ui-notice" role="note">Oy vermek için <Link className="ui-text-link" to={registrationUrl('login', { returnTo: '/yol-haritasi' })}>giriş yap</Link>. Her üye oy verebilir.</p>}
      {early.length > 0 && <section aria-labelledby="early-title"><h2 id="early-title">Betik Yerlisi’ne erken açık</h2>
        <ul className="roadmap-list">{early.map(item => <li key={item.feature} className="roadmap-item"><div><h3>{item.name}</h3><p>{item.description}</p></div></li>)}</ul></section>}
      {items.length === 0 && <p>Listede henüz bir madde yok.</p>}
      {GROUPS.map(([status, title]) => { const group = items.filter(item => item.status === status);
        return group.length > 0 && <section key={status} aria-labelledby={`roadmap-${status}`}><h2 id={`roadmap-${status}`}>{title}</h2>
          <ul className="roadmap-list">{group.map(item => <Item key={item.id} item={item} canVote={canVote} />)}</ul></section>; })}
    </>}
  </Container></div></MainLayout>;
}
