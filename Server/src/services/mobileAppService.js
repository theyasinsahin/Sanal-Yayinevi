// Release gates for the mobile apps, controlled by environment variables so a
// store build can be retired or a feature hidden without shipping a new binary.
const VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
const STORE_HOSTS = { androidStoreUrl: ['play.google.com'], iosStoreUrl: ['apps.apple.com'] };

export const isVersion = value => typeof value === 'string' && VERSION.test(value);

export function mobileConfigProblems(env = process.env) {
  const problems = [];
  for (const name of ['MOBILE_MIN_VERSION', 'MOBILE_LATEST_VERSION']) {
    if (env[name] && !isVersion(env[name].trim())) problems.push(`${name} x.y.z biçiminde olmalı (ör. 1.0.0).`);
  }
  if (env.MOBILE_MIN_VERSION && env.MOBILE_LATEST_VERSION && isVersion(env.MOBILE_MIN_VERSION.trim()) && isVersion(env.MOBILE_LATEST_VERSION.trim())
    && compareVersions(env.MOBILE_MIN_VERSION.trim(), env.MOBILE_LATEST_VERSION.trim()) > 0) {
    problems.push('MOBILE_MIN_VERSION, MOBILE_LATEST_VERSION değerinden büyük olamaz.');
  }
  if (env.MOBILE_FUNDING_ENABLED && !['true', 'false'].includes(env.MOBILE_FUNDING_ENABLED.trim())) problems.push('MOBILE_FUNDING_ENABLED true veya false olmalı.');
  for (const [field, name] of [['androidStoreUrl', 'MOBILE_ANDROID_STORE_URL'], ['iosStoreUrl', 'MOBILE_IOS_STORE_URL']]) {
    if (env[name] && !storeUrl(env[name], STORE_HOSTS[field])) problems.push(`${name} ${STORE_HOSTS[field][0]} üzerinde bir https adresi olmalı.`);
  }
  return problems;
}

export function compareVersions(a, b) {
  const left = a.split('.').map(Number), right = b.split('.').map(Number);
  for (let index = 0; index < 3; index += 1) {
    if (left[index] !== right[index]) return left[index] < right[index] ? -1 : 1;
  }
  return 0;
}

function storeUrl(value, hosts) {
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' && hosts.includes(url.hostname) && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

export function getMobileAppConfig(env = process.env) {
  const minimumVersion = isVersion(env.MOBILE_MIN_VERSION?.trim()) ? env.MOBILE_MIN_VERSION.trim() : '1.0.0';
  const configured = isVersion(env.MOBILE_LATEST_VERSION?.trim()) ? env.MOBILE_LATEST_VERSION.trim() : minimumVersion;
  const flag = env.MOBILE_FUNDING_ENABLED?.trim();
  return {
    minimumVersion,
    latestVersion: compareVersions(configured, minimumVersion) < 0 ? minimumVersion : configured,
    // Real money is not collected yet, so production hides it unless an operator opts in.
    fundingEnabled: flag ? flag === 'true' : env.NODE_ENV !== 'production',
    androidStoreUrl: env.MOBILE_ANDROID_STORE_URL ? storeUrl(env.MOBILE_ANDROID_STORE_URL, STORE_HOSTS.androidStoreUrl) : '',
    iosStoreUrl: env.MOBILE_IOS_STORE_URL ? storeUrl(env.MOBILE_IOS_STORE_URL, STORE_HOSTS.iosStoreUrl) : '',
  };
}
