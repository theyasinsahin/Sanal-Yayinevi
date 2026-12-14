import React, { useEffect, useRef, useState } from 'react';
import { GoogleLogin } from '@react-oauth/google';
import { GOOGLE_LOGIN_URI } from '../../../config/api';
import { isEmbeddedBrowser } from '../../../utils/inAppBrowser';
import { repairGoogleCsrfCookies } from '../../../utils/googleCsrfCookie';
import { discardStoredSession } from '../../../utils/authSession';
import './GoogleSignInButton.css';

// Google draws the button inside its own iframe at a fixed pixel width (200-400). Without an explicit
// width the personalized button ("<Name> olarak oturum aç") is wider than its iframe and gets clipped,
// so the width is measured from the form column and passed in.
const MIN = 200, MAX = 400;
const clamp = value => Math.max(MIN, Math.min(MAX, Math.floor(value)));

export default function GoogleSignInButton({ nonce, onError, text = 'continue_with' }) {
  const box = useRef(null);
  const [width, setWidth] = useState(null);
  const [embedded] = useState(() => isEmbeddedBrowser());

  // Runs before the first measurement, so Google's button is only drawn once stale CSRF cookies and any dead
  // stored session are gone.
  useEffect(() => { repairGoogleCsrfCookies(); discardStoredSession({ onlyInvalid: true }); }, []);

  useEffect(() => {
    const element = box.current;
    if (!element) return undefined;
    let timer;
    const measure = () => {
      const next = clamp(element.clientWidth || MAX);
      // Ignore sub-pixel jitter: every change redraws Google's iframe.
      setWidth(current => (current !== null && Math.abs(current - next) < 8 ? current : next));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(measure, 150); });
    observer.observe(element);
    return () => { clearTimeout(timer); observer.disconnect(); };
  }, []);

  return <>
    {embedded && <p className="google-embedded-note" role="note">Uygulama içi tarayıcıda Google girişi engellenebilir. Sorun yaşarsan bu sayfayı Chrome veya Safari'de aç ya da aşağıdan e-posta ile devam et.</p>}
  <div className="google-auth-wrapper" ref={box}>
    {nonce
      ? width && <GoogleLogin key={width} locale="tr" nonce={nonce} ux_mode="redirect" login_uri={GOOGLE_LOGIN_URI}
        text={text} theme="outline" size="large" shape="rectangular" logo_alignment="left" width={String(width)} onError={onError} />
      : <p role="status">Tarayıcı oturum depolaması kapalı. E-posta ile devam edebilirsiniz.</p>}
  </div>
  </>;
}
