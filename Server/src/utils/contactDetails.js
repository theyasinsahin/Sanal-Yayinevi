import { GraphQLError } from 'graphql';

/** Who may see one piece of contact information, chosen by its owner for each entry separately. */
export const CONTACT_VISIBILITIES = ['EVERYONE', 'FOLLOWERS', 'NOBODY'];

const fail = message => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

// Only the account path is stored and the link is always rebuilt on the known host, so a profile
// can never carry a disguised or script link under a social network's icon.
const account = (label, hosts, base, pattern, prefix = '') => ({ label, hosts, base, pattern, prefix });
const PLATFORMS = {
  INSTAGRAM: account('Instagram', ['instagram.com'], 'https://www.instagram.com/', /^@?([\w.]{1,30})$/),
  X: account('X', ['x.com', 'twitter.com'], 'https://x.com/', /^@?(\w{1,15})$/),
  TIKTOK: account('TikTok', ['tiktok.com'], 'https://www.tiktok.com/', /^@?([\w.]{2,24})$/, '@'),
  YOUTUBE: account('YouTube', ['youtube.com'], 'https://www.youtube.com/', /^(?:@?([\p{L}\p{N}_.·-]{3,30})|((?:channel|c|user)\/[\p{L}\p{N}_.-]{1,100}))$/u, '@'),
  FACEBOOK: account('Facebook', ['facebook.com', 'fb.com'], 'https://www.facebook.com/', /^(?:@?([A-Za-z0-9.]{3,50})|(profile\.php\?id=\d{5,20}))$/),
  LINKEDIN: account('LinkedIn', ['linkedin.com'], 'https://www.linkedin.com/', /^(?:@?([\p{L}\p{N}-]{3,100})|((?:in|company)\/[\p{L}\p{N}-]{2,100}))$/u, 'in/'),
  THREADS: account('Threads', ['threads.net', 'threads.com'], 'https://www.threads.net/', /^@?([\w.]{1,30})$/, '@'),
  PINTEREST: account('Pinterest', ['pinterest.com'], 'https://www.pinterest.com/', /^@?(\w{3,30})$/),
  LETTERBOXD: account('Letterboxd', ['letterboxd.com'], 'https://letterboxd.com/', /^@?(\w{2,15})$/),
  VSCO: account('VSCO', ['vsco.co'], 'https://vsco.co/', /^@?([\w-]{3,30})(?:\/gallery)?$/),
};

export const CONTACT_KINDS = ['PHONE', ...Object.keys(PLATFORMS), 'WEBSITE'];

function parseUrl(text) {
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url : null;
  } catch { return null; }
}

function decodePath(path) {
  try { return decodeURIComponent(path); } catch { return path; }
}

function normalizePhone(text) {
  const compact = text.replace(/[\s().-]/g, '');
  let digits = null;
  if (/^\+\d+$/.test(compact)) digits = compact.slice(1);
  else if (/^00\d+$/.test(compact)) digits = compact.slice(2);
  else if (/^0[2-5]\d{9}$/.test(compact)) digits = `90${compact.slice(1)}`;
  else if (/^[2-5]\d{9}$/.test(compact)) digits = `90${compact}`;
  else if (/^90[2-5]\d{9}$/.test(compact)) digits = compact;
  const valid = digits && (digits.startsWith('90') ? /^90[2-5]\d{9}$/.test(digits) : /^[1-9]\d{7,14}$/.test(digits));
  if (!valid) throw fail('Geçerli bir telefon numarası girin. Yurt dışı numaraları ülke koduyla (+49…) yazın.');
  return `+${digits}`;
}

function normalizeWebsite(text) {
  const url = parseUrl(text);
  if (!url || !/^[^.]+(\.[^.]+)+$/.test(url.hostname) || url.href.length > 300) throw fail('Geçerli bir web sitesi adresi girin.');
  return url.href;
}

function normalizeAccount(kind, text) {
  const { label, hosts, pattern, prefix } = PLATFORMS[kind];
  let candidate = text;
  if (/^https?:/i.test(text) || hosts.some(host => new RegExp(`^([a-z-]+\\.)?${host.replace('.', '\\.')}/`, 'i').test(text))) {
    const url = parseUrl(text);
    const host = url?.hostname.toLowerCase();
    if (!hosts.some(allowed => host === allowed || host?.endsWith(`.${allowed}`))) throw fail(`${label} için kullanıcı adınızı veya ${label} profil bağlantınızı girin.`);
    candidate = decodePath(url.pathname).replace(/^\/+|\/+$/g, '');
    if (candidate === 'profile.php') candidate += `?id=${url.searchParams.get('id')}`;
  }
  const match = candidate.match(pattern);
  if (!match) throw fail(`Geçerli bir ${label} kullanıcı adı veya profil bağlantısı girin.`);
  return match[1] ? prefix + match[1] : match[2];
}

/** Validates the whole list sent by the profile form; empty entries are treated as removed. */
export function normalizeContactDetails(input) {
  const seen = new Set();
  return input.flatMap(({ kind, value, visibility }) => {
    if (!CONTACT_KINDS.includes(kind) || !CONTACT_VISIBILITIES.includes(visibility)) throw fail('Geçersiz iletişim bilgisi.');
    if (seen.has(kind)) throw fail('Her iletişim bilgisi yalnızca bir kez eklenebilir.');
    seen.add(kind);
    const text = value.trim();
    if (!text) return [];
    if (text.length > 300) throw fail('İletişim bilgisi en fazla 300 karakter olabilir.');
    const normalize = { PHONE: normalizePhone, WEBSITE: normalizeWebsite }[kind] ?? (raw => normalizeAccount(kind, raw));
    return [{ kind, value: normalize(text), visibility }];
  });
}

export function contactUrl({ kind, value }) {
  if (kind === 'PHONE') return `tel:${value}`;
  return kind === 'WEBSITE' ? value : PLATFORMS[kind].base + value;
}
