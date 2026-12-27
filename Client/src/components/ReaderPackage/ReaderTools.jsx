import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@apollo/client';
import { BarChartOutlined, HowToVoteOutlined, MenuBookOutlined } from '@mui/icons-material';
import { READER_TOOLS } from '../../graphql/readerPackage';
import ReadingGoals from './ReadingGoals';
import './ReaderPackage.css';

/** The reader's private corner of their own profile. The year in review is left out on purpose: it is a surprise that arrives as a notification.
 * Before packages are on sale only what is open to them is offered. */
export default function ReaderTools() {
  const { data } = useQuery(READER_TOOLS, { fetchPolicy: 'cache-and-network' });
  if (!data?.me) return null;
  const { appFeatures: features, me } = data, selling = features.subscriptions, can = right => me.entitlements.includes(right);
  const links = [
    (selling || can('READER_QUOTE_NOTEBOOK')) && { to: '/defterim', Icon: MenuBookOutlined, title: 'Alıntı defterim', text: 'Çizdiğin satırlar ve kaydettiğin alıntılar, notlarınla birlikte.' },
    features.weeklyReport && (selling || can('READER_WEEKLY_REPORT')) && { to: '/karne', Icon: BarChartOutlined, title: 'Haftalık karnem', text: 'Geçen hafta ne kadar, neyi okudun?' },
    can('ROADMAP_VOTE') && { to: '/yol-haritasi', Icon: HowToVoteOutlined, title: 'Yol haritası', text: 'Betik’e sırada ne eklensin? Oyunu ver.' },
  ].filter(Boolean);
  return <>
    {links.length > 0 && <section className="reader-section" aria-label="Okuma araçların"><h2>Okuma araçların</h2>
      <ul className="reader-links">{links.map(({ to, Icon, title, text }) => <li key={to}><Link to={to}><i className="reader-icon" aria-hidden="true"><Icon fontSize="small" /></i><span><strong>{title}</strong><span>{text}</span></span></Link></li>)}</ul></section>}
    <ReadingGoals writable={can('READER_GOALS')} selling={selling} />
  </>;
}
