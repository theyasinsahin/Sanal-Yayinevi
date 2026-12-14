import React from 'react';
import { Link } from 'react-router-dom';
import { MainLayout } from '../../components/Layout/MainLayout';
import { Container } from '../../components/UI/Container';
import './NotFoundPage.css';

const LINES = 8;

const NotFoundPage = () => (
  <MainLayout>
    <div className="notfound-page">
      <Container maxWidth="6xl">
        <div className="notfound-content">

          {/* Ciltte kalan şerit ve koparılmış sayfa: görsel tümüyle dekoratif */}
          <div className="notfound-visual" aria-hidden="true">
            <div className="notfound-spread">
              <div className="notfound-stub">
                {Array.from({ length: LINES }, (_, index) => <span key={index} className="notfound-line" />)}
              </div>
              <div className="notfound-leaf">
                <span className="notfound-runhead">Betik · Eksik sayfa</span>
                <span className="notfound-folio">404</span>
                {Array.from({ length: LINES }, (_, index) => <span key={index} className="notfound-line" />)}
              </div>
            </div>
          </div>

          <div className="notfound-text">
            <p className="stamp notfound-stamp">Eksik sayfa</p>
            <p className="eyebrow">404 · Sayfa bulunamadı</p>
            <h1 className="notfound-title">
              Kitaptan yırtılmış bir sayfaya <em>denk geldin.</em>
            </h1>
            <p className="notfound-subtitle">
              Aradığın sayfa yerinde değil; hiç yazılmamış, kopmuş ya da
              başka bir yere taşınmış olabilir. Hikâyeye kaldığın yerden devam edebilirsin.
            </p>
            <div className="notfound-actions">
              <Link to="/" className="btn btn-primary btn-large">Ana Sayfaya Dön</Link>
              <Link to="/feed" className="btn btn-outline btn-large">Kitapları Keşfet</Link>
            </div>
          </div>

        </div>
      </Container>
    </div>
  </MainLayout>
);

export default NotFoundPage;
