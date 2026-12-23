import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Menu, Close, Person } from '@mui/icons-material';
import { FiMessageCircle } from 'react-icons/fi';

import MobileMenu from '../MobileMenu';
import ThemeToggle from '../ThemeToggle';
import { useAuth } from '../../../context/AuthContext';
import { Container } from '../../UI/Container';
import NotificationBell from '../../Notification/NotificationBell';
import { useUnreadMessageCount } from '../../../hooks/useMessages';
import Logo from '../../Logo';
import { canAccessPublisherPortal } from '../../../utils/publisher';

import './NavigationBar.css';

// Dergi künyesindeki bölümler gibi sıralanan ana gezinme bağlantıları
const SECTIONS = [
  { to: '/feed', label: 'Keşfet' },
  { to: '/quotes', label: 'Alıntılar' },
  { to: '/printed-books', label: 'Basılı Kitaplar' },
  { to: '/leaderboard', label: 'Aktiflik Tablosu' },
  { to: '/odalar', label: 'Odalar' },
];

const navClass = ({ isActive }) => `nav-item${isActive ? ' active' : ''}`;

// Sayfa kaydırıldığında masthead yoğunlaşır (gölge + buzlu cam)
function useScrolled(offset = 8) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > offset);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [offset]);
  return scrolled;
}

const NavigationBar = () => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const { user } = useAuth();
  const scrolled = useScrolled();
  const { pathname } = useLocation();

  // On the home page the link leads to the same address, so the router leaves the page where it is.
  const goHome = () => {
    setIsMobileMenuOpen(false);
    if (pathname !== '/') return;
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
  };

  // Okunmamış mesaj sayısı — sadece giriş yapılmışsa çalışır
  const unreadCount = useUnreadMessageCount();

  return (
    <nav className={`navigation-bar${scrolled ? ' scrolled' : ''}`} aria-label="Ana gezinme">
      <Container maxWidth="7xl" className="h-full">
        <div className="nav-content">

          <Link to="/" className="nav-logo" onClick={goHome}>
            <Logo />
            <span className="logo-text">Betik</span>
          </Link>

          <div className="desktop-menu">
            <div className="nav-links">
              {SECTIONS.map(section => (
                <NavLink key={section.to} to={section.to} className={navClass}>
                  {section.label}
                </NavLink>
              ))}
            </div>

            <div className="nav-actions">
              {canAccessPublisherPortal(user) && (
                <NavLink to="/publisher" className={navClass}>Yayınevi Portalı</NavLink>
              )}

              {user ? (
                <>
                  <Link to="/create-book" className="btn btn-primary btn-small">
                    Kitap Oluştur
                  </Link>

                  <Link to="/messages" className="nav-icon-btn" title="Mesajlar" aria-label="Mesajlar">
                    <FiMessageCircle aria-hidden="true" />
                    {unreadCount > 0 && (
                      <span className="nav-icon-badge">
                        {unreadCount > 99 ? '99+' : unreadCount}
                      </span>
                    )}
                  </Link>

                  <NotificationBell />

                  <Link to="/profile" className="profile-btn" title="Profilim" aria-label="Profilim">
                    <Person aria-hidden="true" />
                  </Link>
                </>
              ) : (
                <Link to="/login" className="btn btn-outline btn-small">
                  Giriş Yap
                </Link>
              )}
            </div>
          </div>

          <div className="nav-trailing">
            <ThemeToggle />
            <button
              type="button"
              className="mobile-toggle-btn"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              aria-label="Menüyü Aç/Kapat"
              aria-expanded={isMobileMenuOpen}
            >
              {isMobileMenuOpen ? <Close /> : <Menu />}
            </button>
          </div>

        </div>
      </Container>

      <MobileMenu
        isOpen={isMobileMenuOpen}
        onClose={() => setIsMobileMenuOpen(false)}
        user={user}
      />
    </nav>
  );
};

export default NavigationBar;
