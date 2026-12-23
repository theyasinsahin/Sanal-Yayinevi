// Publisher sites whose covers the catalogue uses. They show on the site, but these hosts send no
// CORS header, so a browser cannot draw them into a share image and the server relays them.
// The server contacts no other catalogue host; add one here only after checking it.
const HOSTS = new Set(['img.kitapyurdu.com', 'www.iskultur.com.tr', 'www.yapikrediyayinlari.com.tr', 'iletisim.com.tr']);

export function relayedCover(value) {
  let url;
  try { url = new URL(value); } catch { return null; }
  return url.protocol === 'https:' && HOSTS.has(url.hostname) && !url.port && !url.username && !url.password ? url : null;
}
