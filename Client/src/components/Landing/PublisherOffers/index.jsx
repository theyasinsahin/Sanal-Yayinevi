import React from 'react';
import { useQuery } from '@apollo/client';
import { Link } from 'react-router-dom';
import { Container } from '../../UI/Container';
import { PORTAL_FEATURES } from '../../../graphql/publishing';
import './PublisherOffers.css';

/** The publishers Betik has an agreement with. The texts below turn plural by themselves with the second one. */
export const PARTNERS = [
  { name: 'Melekler Yayıncılık', logo: '/images/publishers/melekler-yayincilik-logo.avif', website: 'https://www.melekleryayincilik.com/' },
];

/** What writers get from publishers on Betik. Not shown while publisher offers are switched off. */
export default function PublisherOffers({ partners = PARTNERS }) {
  const { data } = useQuery(PORTAL_FEATURES);
  if (!data?.appFeatures?.publisherOffers) return null;
  const many = partners.length > 1;
  return (
    <section className="publisher-offers" aria-labelledby="publisher-offers-title">
      <Container maxWidth="7xl">
        <div className="publisher-offers__card">
          <div>
            <p className="publisher-offers__eyebrow">Yazarlar için</p>
            <h2 id="publisher-offers-title">Kitabın okurunu bulsun, <em>{many ? 'yayınevleri' : 'yayınevi'} seni bulsun.</em></h2>
            <p>Teklif iste ya da gelen {many ? 'teklifleri' : 'teklifi'} değerlendir.</p>
            <Link to="/create-book" className="btn btn-primary btn-large">Kitap Oluştur</Link>
          </div>
          <div className="publisher-offers__partners">
            <h3>{many ? 'Anlaşmalı yayınevlerimiz' : 'Anlaşmalı yayınevimiz'}</h3>
            <ul>{partners.map(partner => <li key={partner.name}>
              <a href={partner.website} target="_blank" rel="noopener noreferrer"><img src={partner.logo} alt="" loading="lazy" width="112" height="112" />{partner.name}</a>
            </li>)}</ul>
          </div>
        </div>
      </Container>
    </section>
  );
}
