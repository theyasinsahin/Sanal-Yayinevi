// Google Identity Services writes a double-submit cookie named g_csrf_token on the site's origin, and the
// server accepts the sign-in only when exactly one such cookie arrives. Cookies are not isolated by port,
// so a second one (another path, a parent domain, a sibling dev server on localhost) makes every attempt
// fail until it is removed. A cookie can only be deleted with the same Domain and Path it was set with,
// so every plausible combination is expired.
const NAME = 'g_csrf_token';
const EXPIRED = 'Thu, 01 Jan 1970 00:00:00 GMT';
const FAILURES = new Set(['google_csrf_failed', 'google_auth_failed', 'google_session_lost', 'google_no_credential']);

export function csrfCookieCount(doc = document) {
  return String(doc.cookie || '').split(';').filter(part => part.trim().startsWith(`${NAME}=`)).length;
}

function candidateDomains(hostname) {
  const host = String(hostname || '').toLowerCase();
  if (!host || host === 'localhost' || /^[\d.]+$/.test(host) || host.includes(':')) return [null];
  const labels = host.split('.');
  const domains = [null, host];
  // Never the bare public suffix (".com"): browsers refuse it.
  for (let index = 1; index < labels.length - 1; index += 1) domains.push(labels.slice(index).join('.'));
  return domains;
}

function candidatePaths(pathname) {
  const paths = ['/'];
  let current = '';
  String(pathname || '/').split('/').filter(Boolean).forEach(segment => {
    current += `/${segment}`;
    paths.push(current);
  });
  return paths;
}

export function clearGoogleCsrfCookies(doc = document, location = window.location) {
  candidateDomains(location.hostname).forEach(domain => {
    candidatePaths(location.pathname).forEach(path => {
      doc.cookie = `${NAME}=; Expires=${EXPIRED}; Max-Age=0; Path=${path}${domain ? `; Domain=${domain}` : ''}`;
    });
  });
}

// Run before Google's button is drawn so the button writes one fresh cookie. A leftover cookie is removed when
// there are several of them, or when the previous attempt already ended in a Google sign-in error.
export function repairGoogleCsrfCookies(doc = document, location = window.location) {
  const error = new URLSearchParams(location.search).get('error');
  if (csrfCookieCount(doc) > 1 || (FAILURES.has(error) && csrfCookieCount(doc) > 0)) {
    clearGoogleCsrfCookies(doc, location);
    return true;
  }
  return false;
}
