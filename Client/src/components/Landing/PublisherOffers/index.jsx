import React from 'react';
import { useQuery } from '@apollo/client';
import { Link } from 'react-router-dom';
import { Container } from '../../UI/Container';
import { PORTAL_FEATURES } from '../../../graphql/publishing';
import './PublisherOffers.css';

/** What writers get from publishers on Betik. Not shown while publisher offers are switched off; no publisher is named. */
export default function PublisherOffers() {
  const { data } = useQuery(PORTAL_FEATURES);
  if (!data?.appFeatures?.publisherOffers) return null;
  return (
    <section className="publisher-offers" aria-labelledby="publisher-offers-title">
      <Container maxWidth="7xl">
        <div className="publisher-offers__card">
          <div>
            <p className="publisher-offers__eyebrow">Yazarlar için</p>
            <h2 id="publisher-offers-title">Kitabın okurunu bulsun, <em>yayınevleri seni bulsun.</em></h2>
            <p>Teklif iste ya da gelen teklifleri değerlendir.</p>
          </div>
          <Link to="/create-book" className="btn btn-primary btn-large">Kitap Oluştur</Link>
        </div>
      </Container>
    </section>
  );
}
