import { jest } from '@jest/globals';
import { keepAliveConfig, startKeepAlive, DEFAULT_KEEP_ALIVE_INTERVAL_MS } from '../src/services/keepAlive.js';

const render = overrides => ({ NODE_ENV: 'production', RENDER: 'true', RENDER_EXTERNAL_URL: 'https://betik-api.onrender.com', ...overrides });
const quietLogger = () => ({ log: jest.fn(), warn: jest.fn() });

describe('keepAliveConfig', () => {
  test('is on by default on Render and pings the public /healthz every 10 minutes', () => {
    expect(keepAliveConfig(render())).toEqual({ url: 'https://betik-api.onrender.com/healthz', intervalMs: 10 * 60 * 1000, warnings: [] });
  });

  test('stays off locally, in tests and when explicitly disabled', () => {
    expect(keepAliveConfig({ NODE_ENV: 'development' })).toBeNull();
    expect(keepAliveConfig(render({ NODE_ENV: 'test' }))).toBeNull();
    expect(keepAliveConfig(render({ KEEP_ALIVE_ENABLED: 'false' }))).toBeNull();
    expect(keepAliveConfig({ NODE_ENV: 'production', RENDER_EXTERNAL_URL: 'https://betik-api.onrender.com' })).toBeNull();
  });

  test('KEEP_ALIVE_URL overrides the Render address and works outside Render', () => {
    expect(keepAliveConfig({ KEEP_ALIVE_URL: 'https://api.example.test/healthz' }).url).toBe('https://api.example.test/healthz');
    expect(keepAliveConfig(render({ KEEP_ALIVE_URL: 'https://api.example.test/healthz' })).url).toBe('https://api.example.test/healthz');
  });

  test('rejects unsafe addresses and keeps the interval under the 15 minute idle limit', () => {
    expect(keepAliveConfig({ KEEP_ALIVE_URL: 'not a url' }).url).toBeNull();
    expect(keepAliveConfig({ KEEP_ALIVE_URL: 'ftp://api.example.test/' }).url).toBeNull();
    expect(keepAliveConfig({ KEEP_ALIVE_URL: 'https://user:pass@api.example.test/' }).url).toBeNull();
    for (const value of ['15m', '30000', String(15 * 60 * 1000), '600000.5']) {
      const config = keepAliveConfig(render({ KEEP_ALIVE_INTERVAL_MS: value }));
      expect(config.intervalMs).toBe(DEFAULT_KEEP_ALIVE_INTERVAL_MS);
      expect(config.warnings).toHaveLength(1);
    }
    expect(keepAliveConfig(render({ KEEP_ALIVE_INTERVAL_MS: '300000' })).intervalMs).toBe(300000);
  });
});

describe('startKeepAlive', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('requests the public URL on every interval and stops cleanly', async () => {
    const fetchImpl = jest.fn(async () => new Response('{"status":"ok"}', { status: 200 }));
    const logger = quietLogger();
    const stop = startKeepAlive({ env: render(), fetchImpl, logger });
    expect(fetchImpl).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(10 * 60 * 1000);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, options] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://betik-api.onrender.com/healthz');
    expect(options.method).toBe('GET');
    expect(options.signal).toBeInstanceOf(AbortSignal);

    await jest.advanceTimersByTimeAsync(20 * 60 * 1000);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    stop();
    await jest.advanceTimersByTimeAsync(60 * 60 * 1000);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(logger.warn).not.toHaveBeenCalled();
  });

  test('logs failures without crashing, keeps trying and reports recovery', async () => {
    const fetchImpl = jest.fn()
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(new Response('', { status: 200 }));
    const logger = quietLogger();
    const stop = startKeepAlive({ env: render(), fetchImpl, logger });
    await jest.advanceTimersByTimeAsync(30 * 60 * 1000);
    stop();
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(logger.warn).toHaveBeenCalledTimes(2);
    expect(logger.warn.mock.calls[0][0]).toMatch(/fetch failed/);
    expect(logger.warn.mock.calls[1][0]).toMatch(/HTTP 503/);
    expect(logger.log).toHaveBeenLastCalledWith(expect.stringMatching(/yeniden başarılı/));
  });

  test('does not overlap a slow request with the next tick', async () => {
    let release;
    const fetchImpl = jest.fn(() => new Promise(resolve => { release = () => resolve(new Response('', { status: 200 })); }));
    const stop = startKeepAlive({ env: render({ KEEP_ALIVE_INTERVAL_MS: '60000' }), fetchImpl, logger: quietLogger() });
    await jest.advanceTimersByTimeAsync(3 * 60 * 1000);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    release();
    await jest.advanceTimersByTimeAsync(60 * 1000);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    stop();
  });

  test('does nothing when disabled', async () => {
    const fetchImpl = jest.fn();
    const logger = quietLogger();
    startKeepAlive({ env: { NODE_ENV: 'development' }, fetchImpl, logger })();
    await jest.advanceTimersByTimeAsync(60 * 60 * 1000);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(logger.log).not.toHaveBeenCalled();
  });
});
