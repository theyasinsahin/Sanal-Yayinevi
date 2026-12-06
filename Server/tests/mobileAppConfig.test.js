import { graphql } from 'graphql';
import schema from '../src/graphql/schema.js';
import { compareVersions, getMobileAppConfig, mobileConfigProblems } from '../src/services/mobileAppService.js';
import { validateServerEnvironment } from '../src/config/startup.js';

const base = { MONGO_URI: 'mongodb://localhost:27017/test', JWT_SECRET: 'x'.repeat(40) };

test('defaults accept every version and hide funding only in production', () => {
  expect(getMobileAppConfig({ NODE_ENV: 'development' })).toEqual({
    minimumVersion: '1.0.0', latestVersion: '1.0.0', fundingEnabled: true, androidStoreUrl: '', iosStoreUrl: '' });
  expect(getMobileAppConfig({ NODE_ENV: 'production' }).fundingEnabled).toBe(false);
  expect(getMobileAppConfig({ NODE_ENV: 'production', MOBILE_FUNDING_ENABLED: 'true' }).fundingEnabled).toBe(true);
  expect(getMobileAppConfig({ NODE_ENV: 'development', MOBILE_FUNDING_ENABLED: 'false' }).fundingEnabled).toBe(false);
});

test('configured versions and store links are returned, latest never trails the minimum', () => {
  expect(getMobileAppConfig({ MOBILE_MIN_VERSION: '1.2.0', MOBILE_LATEST_VERSION: '1.4.1',
    MOBILE_ANDROID_STORE_URL: 'https://play.google.com/store/apps/details?id=tr.betik.app',
    MOBILE_IOS_STORE_URL: 'https://apps.apple.com/app/id123456789' })).toMatchObject({
    minimumVersion: '1.2.0', latestVersion: '1.4.1',
    androidStoreUrl: 'https://play.google.com/store/apps/details?id=tr.betik.app', iosStoreUrl: 'https://apps.apple.com/app/id123456789' });
  expect(getMobileAppConfig({ MOBILE_MIN_VERSION: '2.0.0' }).latestVersion).toBe('2.0.0');
});

test('invalid values never reach the app and unsafe store links are dropped', () => {
  expect(getMobileAppConfig({ MOBILE_MIN_VERSION: 'latest', MOBILE_LATEST_VERSION: '1.x' })).toMatchObject({ minimumVersion: '1.0.0', latestVersion: '1.0.0' });
  const links = getMobileAppConfig({ MOBILE_ANDROID_STORE_URL: 'https://evil.example/app', MOBILE_IOS_STORE_URL: 'http://apps.apple.com/app/id1' });
  expect(links).toMatchObject({ androidStoreUrl: '', iosStoreUrl: '' });
  expect(getMobileAppConfig({ MOBILE_IOS_STORE_URL: 'https://user:pass@apps.apple.com/app/id1' }).iosStoreUrl).toBe('');
});

test('versions compare numerically, not as text', () => {
  expect(compareVersions('1.10.0', '1.9.0')).toBe(1);
  expect(compareVersions('1.0.0', '1.0.0')).toBe(0);
  expect(compareVersions('0.9.9', '1.0.0')).toBe(-1);
});

test('startup rejects malformed release settings with readable messages', () => {
  expect(mobileConfigProblems({})).toEqual([]);
  expect(validateServerEnvironment({ ...base, MOBILE_MIN_VERSION: '1.0.0', MOBILE_LATEST_VERSION: '1.1.0', MOBILE_FUNDING_ENABLED: 'true' })).toEqual({ port: 5000 });
  expect(() => validateServerEnvironment({ ...base, MOBILE_MIN_VERSION: '1.0' })).toThrow(/MOBILE_MIN_VERSION/);
  expect(() => validateServerEnvironment({ ...base, MOBILE_MIN_VERSION: '2.0.0', MOBILE_LATEST_VERSION: '1.0.0' })).toThrow(/büyük olamaz/);
  expect(() => validateServerEnvironment({ ...base, MOBILE_FUNDING_ENABLED: 'yes' })).toThrow(/MOBILE_FUNDING_ENABLED/);
  expect(() => validateServerEnvironment({ ...base, MOBILE_ANDROID_STORE_URL: 'https://example.com' })).toThrow(/MOBILE_ANDROID_STORE_URL/);
});

test('the public query resolves without a signed-in user', async () => {
  const result = await graphql({ schema, source: '{ mobileAppConfig { minimumVersion latestVersion fundingEnabled androidStoreUrl iosStoreUrl } }', contextValue: {} });
  expect(result.errors).toBeUndefined();
  expect(result.data.mobileAppConfig).toMatchObject({ minimumVersion: expect.stringMatching(/^\d+\.\d+\.\d+$/), fundingEnabled: expect.any(Boolean) });
});
