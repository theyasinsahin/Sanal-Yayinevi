// Render Free web services spin down after 15 minutes without inbound HTTP
// requests or WebSocket messages; the next request then waits about a minute.
// This pinger requests the service's own PUBLIC URL, so the request leaves the
// instance and re-enters through Render's proxy as ordinary inbound traffic.
// It cannot wake a stopped instance: an external monitor remains the backup
// (docs/render-keep-alive.md).

export const DEFAULT_KEEP_ALIVE_INTERVAL_MS = 10 * 60 * 1000;
const MIN_INTERVAL_MS = 60 * 1000;
// Must stay below Render's 15-minute idle limit with room for a slow request.
const MAX_INTERVAL_MS = 14 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 30 * 1000;

export const KEEP_ALIVE_PATH = '/healthz';

/**
 * Returns `{ url, intervalMs, warnings }`, or `null` when keep-alive is off.
 * On by default only on Render (Render sets RENDER=true and RENDER_EXTERNAL_URL);
 * KEEP_ALIVE_URL enables it elsewhere and KEEP_ALIVE_ENABLED=false turns it off.
 */
export function keepAliveConfig(env = process.env) {
  if (env.KEEP_ALIVE_ENABLED === 'false' || env.NODE_ENV === 'test') return null;
  const warnings = [];
  let url;
  try {
    if (env.KEEP_ALIVE_URL) url = new URL(env.KEEP_ALIVE_URL);
    else if (env.RENDER === 'true' && env.RENDER_EXTERNAL_URL) url = new URL(KEEP_ALIVE_PATH, env.RENDER_EXTERNAL_URL);
    else return null;
  } catch {
    return { url: null, intervalMs: 0, warnings: ['KEEP_ALIVE_URL geçerli bir adres değil; keep-alive kapalı.'] };
  }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
    return { url: null, intervalMs: 0, warnings: ['Keep-alive adresi http(s) olmalı ve kimlik bilgisi içermemeli; keep-alive kapalı.'] };
  }

  let intervalMs = DEFAULT_KEEP_ALIVE_INTERVAL_MS;
  if (env.KEEP_ALIVE_INTERVAL_MS) {
    const value = Number(env.KEEP_ALIVE_INTERVAL_MS);
    if (Number.isInteger(value) && value >= MIN_INTERVAL_MS && value <= MAX_INTERVAL_MS) intervalMs = value;
    else warnings.push(`KEEP_ALIVE_INTERVAL_MS ${MIN_INTERVAL_MS}-${MAX_INTERVAL_MS} arasında tam sayı olmalı; 10 dakika kullanılıyor.`);
  }
  return { url: url.href, intervalMs, warnings };
}

/** Starts the self-ping loop; returns a stop function (a no-op when disabled). */
export function startKeepAlive({ env = process.env, fetchImpl = globalThis.fetch, logger = console } = {}) {
  const config = keepAliveConfig(env);
  if (!config) return () => {};
  config.warnings.forEach(warning => logger.warn(warning));
  if (!config.url) return () => {};

  const { host, pathname } = new URL(config.url);
  let inFlight = false;
  let failing = false;
  const tick = async () => {
    if (inFlight) return;
    inFlight = true;
    try {
      const response = await fetchImpl(config.url, {
        method: 'GET',
        headers: { 'user-agent': 'betik-keep-alive/1.0', 'cache-control': 'no-cache' },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      await response.body?.cancel().catch(() => {});
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      if (failing) logger.log(`Keep-alive yeniden başarılı (${host}).`);
      failing = false;
    } catch (error) {
      // Any response still counted as inbound traffic; log so outages are visible.
      logger.warn(`Keep-alive isteği başarısız (${host}): ${error?.name === 'TimeoutError' ? 'zaman aşımı' : error?.message || 'bilinmeyen hata'}`);
      failing = true;
    } finally {
      inFlight = false;
    }
  };

  const timer = setInterval(tick, config.intervalMs);
  timer.unref();
  logger.log(`Keep-alive etkin: ${Math.round(config.intervalMs / 60000)} dakikada bir ${host}${pathname}`);
  return () => clearInterval(timer);
}
