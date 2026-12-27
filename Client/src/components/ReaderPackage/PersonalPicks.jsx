import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@apollo/client';
import { PERSONAL_RECOMMENDATIONS, READER_SETTINGS } from '../../graphql/readerPackage';
import BookGrid from '../Books/BookGrid';
import './ReaderPackage.css';

const SETTINGS = '/profile?sekme=settings&bolum=gizlilik';
const NOTICES = {
  PREPARING: 'Okuma geçmişine göre önerin hazırlanıyor. Biraz sonra yeniden bak.',
  UNAVAILABLE: 'Bu haftanın kişisel önerisi hazırlanamadı. Aşağıdaki öneriler sana açık.',
};

/** Weekly picks made from the reading history, above the simple recommendations. Only for members with the right. */
export default function PersonalPicks() {
  const { data: settings } = useQuery(READER_SETTINGS);
  const open = Boolean(settings?.appFeatures.aiRecommendations && settings.me?.entitlements.includes('READER_AI_RECOMMENDATIONS'));
  const { data } = useQuery(PERSONAL_RECOMMENDATIONS, { variables: { limit: 6 }, skip: !open, fetchPolicy: 'cache-and-network' });
  const picks = data?.personalRecommendations;
  if (!open || !picks) return null;
  if (picks.state === 'SWITCHED_OFF') return <p className="ui-notice">Okuma geçmişine göre kişisel öneri de alabilirsin. <Link to={SETTINGS}>Ayarlardan aç</Link></p>;
  if (NOTICES[picks.state]) return <p className="ui-notice" role="status">{NOTICES[picks.state]}</p>;
  if (picks.state !== 'PERSONAL' || !picks.items.length) return null;
  return <section className="personal-picks" aria-labelledby="personal-picks-title"><h2 id="personal-picks-title">Bu hafta sana özel</h2>
    <p className="reader-note">Yapay zekâ, okuduğun türlere bakarak seçti. <Link to={SETTINGS}>Ayarlardan kapat</Link></p>
    <BookGrid books={picks.items.map(item => item.book)} recommendations={picks.items} /></section>;
}
