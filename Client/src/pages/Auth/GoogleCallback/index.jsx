// src/pages/Auth/GoogleCallback/index.jsx
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { consumeGoogleLoginNonce } from '../../../utils/googleLoginNonce';
import { useAuth } from '../../../context/AuthContext';
import { MainLayout } from '../../../components/Layout/MainLayout';
import { finishRegistrationIntent } from '../../../utils/registrationIntent';
import GoogleRegistration from './GoogleRegistration';
import './GoogleCallback.css';

// Backend (/auth/google/callback) doğrulamayı bitirdikten sonra bizi
// buraya ?token=...&user=... ile yönlendirir. Bu sayfanın tek işi:
// URL'deki bilgiyi oku, AuthContext.login() ile mevcut auth akışına
// (localStorage + user state) aktar, sonra temiz bir sayfaya geç.
const GoogleCallback = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();
  const [registration, setRegistration] = useState(null);
  const handled = useRef(false); // StrictMode / çift render'da iki kez çalışmasın

  useEffect(() => {
    if (handled.current) return;
    handled.current = true;

    const searchParams = new URLSearchParams(location.hash.slice(1));
    const token = searchParams.get('token');
    const userParam = searchParams.get('user');
    const registrationToken = searchParams.get('registration');

    // Bind the verified Google nonce to the initiating tab; arbitrary callback
    // links cannot sign a victim into an attacker's account.
    const validNonce = consumeGoogleLoginNonce(searchParams.get('nonce'));
    window.history.replaceState(null, '', window.location.pathname);
    if (!registrationToken && (!token || !userParam)) {
      navigate('/login?error=google_auth_failed', { replace: true });
      return;
    }
    // A valid sign-in whose starting tab is gone (opened in another tab or app, storage cleared, or too slow)
    // gets its own message instead of the generic failure.
    if (!validNonce) {
      navigate('/login?error=google_session_lost', { replace: true });
      return;
    }

    if (registrationToken) { setRegistration({ registrationToken, name: searchParams.get('name') || '' }); return; }

    try {
      // URLSearchParams zaten decode ediyor, ekstra decodeURIComponent gerekmiyor
      const userData = JSON.parse(userParam);
      if (typeof userData.id !== 'string' || !userData.id) throw new Error('Invalid session');
      login(token, userData.id, userData);
      navigate(finishRegistrationIntent({ userId: userData.id }), { replace: true });
    } catch (err) {
      console.error('Google giriş yanıtı işlenemedi.');
      navigate('/login?error=google_auth_failed', { replace: true });
    }
  }, [location.hash, login, navigate]);

  const registered = ({ token, user }) => {
    login(token, user.id, user);
    navigate(finishRegistrationIntent({ userId: user.id, isNewAccount: true }), { replace: true });
  };

  return (
    <MainLayout>
      <div className="google-callback-wait">
        {registration ? <GoogleRegistration {...registration} onDone={registered} /> : <p role="status" className="type-label"><span className="type-caret">Google ile giriş yapılıyor</span></p>}
      </div>
    </MainLayout>
  );
};

export default GoogleCallback;
