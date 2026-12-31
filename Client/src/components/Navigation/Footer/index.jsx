import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@apollo/client';
import Newsletter from './Newsletter';
import SocialLinks from './SocialLinks';
import StoreLinks from './StoreLinks';
import { Container } from '../../UI/Container';
import Logo from '../../Logo';
import { FOOTER_FEATURES } from '../../../graphql/subscription';

import './Footer.css';

const COLUMNS = [
  {
    title: 'Platform',
    links: [
      { to: '/feed', label: 'Keşfet' },
      { to: '/create-book', label: 'Kitap Yaz' },
      { to: '/authors', label: 'Yazarlar' },
      { to: '/printed-books', label: 'Basılı Kitaplar' },
      { to: '/odalar', label: 'Yazı Odaları' },
    ],
  },
  {
    title: 'Kurumsal',
    links: [
      { to: '/about', label: 'Hakkımızda' },
      { to: '/contact', label: 'İletişim' },
      { to: '/contact#oner', label: 'Betik’e öner' },
      { to: '/terms', label: 'Kullanım Koşulları' },
      { to: '/privacy', label: 'Gizlilik Politikası' },
    ],
  },
];

/** Pages behind a feature flag; while it is closed nothing in the menu points to them. */
function FeatureLinks() {
  const { data } = useQuery(FOOTER_FEATURES), { subscriptions, packagePreview, roadmap } = data?.appFeatures || {};
  return <>
    {(subscriptions || packagePreview) && <li><Link to="/paketler">Paketler</Link></li>}
    {roadmap && <li><Link to="/yol-haritasi">Yol Haritası</Link></li>}
  </>;
}

const Footer = () => (
  <footer className="footer">
    <Container maxWidth="7xl">

      {/* Kapanış sahnesi: büyük edebi cümle + çağrı */}
      <div className="footer-curtain">
        <p className="footer-curtain-eyebrow">Son söz</p>
        <p className="footer-curtain-title">
          Her büyük kitap <em>bir taslakla</em> başlar.
        </p>
        <Link to="/create-book" className="btn btn-primary btn-large footer-curtain-cta">
          Yazmaya başla
        </Link>
      </div>

      <div className="footer-grid">
        <div className="footer-brand">
          <Link to="/" className="footer-logo">
            <Logo />
          </Link>
          <p className="brand-desc">
            Hayalinizdeki kitabı gerçeğe dönüştüren, yazarları ve okurları buluşturan yeni nesil dijital yayıncılık platformu.
          </p>
          <SocialLinks />
          <StoreLinks />
        </div>

        {COLUMNS.map(column => (
          <nav className="footer-column" key={column.title} aria-label={column.title}>
            <h2 className="col-title">{column.title}</h2>
            <ul className="footer-links">
              {column.links.map(link => (
                <li key={link.to}><Link to={link.to}>{link.label}</Link></li>
              ))}
              {column.title === 'Platform' && <FeatureLinks />}
            </ul>
          </nav>
        ))}

        <div className="footer-column footer-newsletter">
          <h2 className="col-title">Haberdar Ol</h2>
          <p className="newsletter-desc">
            Yeni çıkan kitaplar ve yazarlık ipuçları için bültenimize abone olun.
          </p>
          <Newsletter />
        </div>
      </div>

      <div className="footer-bottom">
        <p className="copyright-text">
          &copy; {new Date().getFullYear()} Betik. Tüm hakları saklıdır.
        </p>
        <p className="footer-colophon">Yaz · Oku · Paylaş · Bastır</p>
      </div>

    </Container>
  </footer>
);

export default Footer;
