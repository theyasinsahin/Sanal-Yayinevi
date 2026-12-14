const key = 'betik:google-login-nonce';
// A nonce is handed out for ten minutes, but the button that carries it can stay on screen much longer,
// and Google's own credential is valid for about an hour: accept the return trip for that long.
const REUSE_MS = 10 * 60000;
const ACCEPT_MS = 55 * 60000;
export function googleLoginNonce() {
  let stored;
  try { stored = JSON.parse(sessionStorage.getItem(key) || 'null'); } catch { /* replace invalid browser state */ }
  if (stored?.nonce && Date.now() - stored.createdAt < REUSE_MS) return stored.nonce;
  const nonce = Array.from(window.crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
  try { sessionStorage.setItem(key, JSON.stringify({ nonce, createdAt: Date.now() })); }
  catch { return null; } // Email authentication remains available without tab storage.
  return nonce;
}
export function consumeGoogleLoginNonce(nonce) {
  let stored;
  try {
    stored = JSON.parse(sessionStorage.getItem(key) || 'null');
    sessionStorage.removeItem(key);
  } catch { return false; }
  return Boolean(stored && /^[a-f0-9]{64}$/.test(nonce || '') && nonce === stored.nonce && Date.now() - stored.createdAt < ACCEPT_MS && stored.createdAt <= Date.now());
}
