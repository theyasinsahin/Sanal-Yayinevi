import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMediaQuery } from './useMediaQuery';

// Telefon ölçeğinde okuyucu için tam ekran modu.
//  - Uygulama arayüzü (gezinme çubuğu, okuyucu araç çubuğu) gizlenir; metnin ortasına tek dokunuş çubuğu
//    geçici olarak getirir/gizler.
//  - Fullscreen API olan tarayıcılarda (Android Chrome) gerçek tam ekrana da geçilir. iPhone Safari bu API'yi
//    sunmaz: orada yalnızca uygulama arayüzü gizlenir (ana ekrana eklenen PWA zaten tam ekrandır).
//  - Son durum cihazda hatırlanır.
export const READER_PHONE_QUERY = '(max-width: 640px)';
export const READER_IMMERSIVE_KEY = 'app_reader_immersive';
const TAP_MAX_MOVE = 10;
const TAP_MAX_MS = 500;
// Dokunuşun çubuğu açıp kapatmaması gereken öğeler: etkileşimli kontroller ve açık paneller.
const INTERACTIVE = 'a, button, input, textarea, select, summary, label, audio, video, [role="button"], [role="dialog"], [aria-modal="true"], [contenteditable="true"]';
const CLASS_NAME = 'reader-immersive';

const readPreference = () => {
  try { return localStorage.getItem(READER_IMMERSIVE_KEY) === '1'; } catch { return false; }
};
const writePreference = value => {
  try { localStorage.setItem(READER_IMMERSIVE_KEY, value ? '1' : '0'); } catch { /* Depolama kapalıysa tercih yalnızca bu oturumda geçerlidir. */ }
};
const fullscreenElement = () => document.fullscreenElement || document.webkitFullscreenElement || null;
const canFullscreen = () => {
  const root = document.documentElement;
  return Boolean(root.requestFullscreen || root.webkitRequestFullscreen) && document.fullscreenEnabled !== false;
};
const requestFullscreen = () => {
  const root = document.documentElement;
  const result = root.requestFullscreen ? root.requestFullscreen({ navigationUI: 'hide' }) : root.webkitRequestFullscreen?.();
  return Promise.resolve(result);
};
const leaveFullscreen = () => {
  const result = document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen?.();
  return Promise.resolve(result).catch(() => {});
};

export function useReaderImmersive({ escapeEnabled = true } = {}) {
  const isPhone = useMediaQuery(READER_PHONE_QUERY);
  const [preferred, setPreferred] = useState(readPreference);
  const [chromeVisible, setChromeVisible] = useState(false);
  const active = isPhone && preferred;
  const ownsFullscreen = useRef(false);
  const attemptedRestore = useRef(false);
  const pointerStart = useRef(null);

  const tryFullscreen = useCallback(() => {
    if (!canFullscreen() || fullscreenElement()) return;
    requestFullscreen().then(() => { ownsFullscreen.current = true; }, () => {});
  }, []);

  const enter = useCallback(() => {
    setPreferred(true);
    setChromeVisible(false);
    writePreference(true);
    tryFullscreen();
  }, [tryFullscreen]);

  const exit = useCallback(() => {
    setPreferred(false);
    setChromeVisible(false);
    writePreference(false);
    if (ownsFullscreen.current && fullscreenElement()) leaveFullscreen();
    ownsFullscreen.current = false;
  }, []);

  // Arayüzü gizleyen sınıf ve taşma güvenli alanı için viewport-fit=cover yalnızca mod açıkken uygulanır.
  useEffect(() => {
    if (!active) return undefined;
    const root = document.documentElement;
    const meta = document.querySelector('meta[name="viewport"]');
    const previous = meta?.getAttribute('content');
    root.classList.add(CLASS_NAME);
    if (meta && previous && !previous.includes('viewport-fit')) meta.setAttribute('content', `${previous}, viewport-fit=cover`);
    return () => {
      root.classList.remove(CLASS_NAME);
      if (meta && previous != null) meta.setAttribute('content', previous);
    };
  }, [active]);

  // Sistem hareketiyle (geri hareketi, durum çubuğundan kaydırma) tam ekrandan çıkılırsa mod da kapanır.
  useEffect(() => {
    const onChange = () => {
      if (fullscreenElement() || !ownsFullscreen.current) return;
      ownsFullscreen.current = false;
      setPreferred(false);
      setChromeVisible(false);
      writePreference(false);
    };
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('webkitfullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('webkitfullscreenchange', onChange);
    };
  }, []);

  useEffect(() => {
    if (!active || !escapeEnabled) return undefined;
    const onKeyDown = event => { if (event.key === 'Escape') exit(); };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [active, escapeEnabled, exit]);

  // Okuyucudan ayrılırken ya da ekran telefon ölçeğinden çıkınca gerçek tam ekran açık kalmasın.
  useEffect(() => () => {
    if (ownsFullscreen.current && fullscreenElement()) leaveFullscreen();
    ownsFullscreen.current = false;
  }, []);
  useEffect(() => {
    if (!isPhone && ownsFullscreen.current && fullscreenElement()) { leaveFullscreen(); ownsFullscreen.current = false; }
  }, [isPhone]);

  const tapHandlers = useMemo(() => ({
    onPointerDown: event => {
      pointerStart.current = event.isPrimary ? { x: event.clientX, y: event.clientY, time: event.timeStamp } : null;
    },
    onPointerCancel: () => { pointerStart.current = null; },
    onPointerUp: event => {
      const start = pointerStart.current;
      pointerStart.current = null;
      if (!active || !start || event.button > 0) return;
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > TAP_MAX_MOVE || event.timeStamp - start.time > TAP_MAX_MS) return;
      if (event.target?.closest?.(INTERACTIVE) || window.getSelection?.()?.toString()) return;
      // Sayfa kayıtlı tercihle (kullanıcı hareketi olmadan) açıldıysa ilk dokunuşta gerçek tam ekran denenir.
      if (!attemptedRestore.current) { attemptedRestore.current = true; tryFullscreen(); }
      setChromeVisible(visible => !visible);
    },
  }), [active, tryFullscreen]);

  return { available: isPhone, active, chromeVisible, enter, exit, tapHandlers };
}

export default useReaderImmersive;
