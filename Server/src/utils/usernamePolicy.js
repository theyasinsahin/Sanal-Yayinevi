// One place for username rules (Ş12). Existing accounts keep their names; these rules apply to new
// names and to changes. Uniqueness is case- and Turkish-letter-insensitive through usernameKey.
export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
export const USERNAME_CHANGE_DAYS = 30;
export const USERNAME_HOLD_DAYS = 30;

export const RESERVED_USERNAMES = new Set(['admin', 'administrator', 'betik', 'destek', 'support', 'yardim', 'help',
  'moderator', 'mod', 'sistem', 'system', 'root', 'api', 'www', 'iletisim', 'guvenlik', 'odalar', 'oturumlar', 'kitap',
  'yazar', 'editor', 'yayinevi', 'null', 'undefined']);

const TURKISH = { ç: 'c', Ç: 'c', ğ: 'g', Ğ: 'g', ı: 'i', I: 'i', İ: 'i', ö: 'o', Ö: 'o', ş: 's', Ş: 's', ü: 'u', Ü: 'u' };

// Turkish letters become their Latin base; other accents are dropped; everything is lower case.
export const transliterate = value => String(value ?? '')
  .replace(/[çÇğĞıIİöÖşŞüÜ]/gu, letter => TURKISH[letter])
  .normalize('NFKD').replace(/\p{M}/gu, '')
  .toLowerCase();

// What a typed name becomes before validation: trimmed, Turkish letters converted, lower case.
export const normalizeUsername = value => transliterate(String(value ?? '').trim());

// Uniqueness key; also covers legacy names with capitals or Turkish letters.
export const usernameKey = value => normalizeUsername(value);

// A legacy name that has no usernameKey yet (before the backfill) cannot be found by its key, and a plain
// case-insensitive match misses "Şükrü" for the key "sukru". Each letter of the key therefore matches every
// spelling that usernameKey() folds into it, so the new name cannot be claimed while the old one exists.
const FOLDED = { a: 'aAâÂ', c: 'cCçÇ', g: 'gGğĞ', i: 'iIıİîÎ', o: 'oOöÖ', s: 'sSşŞ', u: 'uUüÜûÛ' };
export const legacyUsernamePattern = key => Array.from(String(key)).map(char => (
  FOLDED[char] ? `[${FOLDED[char]}]` : char.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')
)).join('');

const reservedKey = name => name.replace(/[._]/gu, '');

/** Returns a Turkish error for an invalid (already normalized) name, or null when the format is allowed. */
export function usernameError(name) {
  if (typeof name !== 'string' || name.length < USERNAME_MIN || name.length > USERNAME_MAX) return `Kullanıcı adı ${USERNAME_MIN}–${USERNAME_MAX} karakter olmalı.`;
  if (!/^[a-z0-9._]+$/u.test(name)) return 'Kullanıcı adında yalnızca küçük harf, rakam, nokta ve alt çizgi kullanılabilir.';
  if (name.startsWith('.') || name.endsWith('.')) return 'Kullanıcı adı nokta ile başlayamaz veya bitemez.';
  if (name.includes('..')) return 'Kullanıcı adında art arda iki nokta olamaz.';
  if (RESERVED_USERNAMES.has(name) || RESERVED_USERNAMES.has(reservedKey(name))) return 'Bu kullanıcı adı Betik için ayrılmış.';
  return null;
}

const ADJECTIVES = ['sessiz', 'meraklı', 'gezgin', 'uykusuz', 'yalnız', 'hayalci', 'sakin', 'dalgın', 'eski', 'genç',
  'mavi', 'kuzey', 'gece', 'sabah', 'derin', 'ince', 'yavaş', 'cesur', 'neşeli', 'gizli'].map(transliterate);
const NOUNS = ['kalem', 'okur', 'sayfa', 'defter', 'satır', 'kitap', 'mürekkep', 'mektup', 'köşe', 'fener',
  'ada', 'kuyu', 'bulut', 'masal', 'yolcu', 'baykuş', 'serçe', 'çınar', 'liman', 'gemi'].map(transliterate);

const clip = value => value.slice(0, USERNAME_MAX).replace(/[._]+$/u, '');
const tidy = value => clip(normalizeUsername(value).replace(/[^a-z0-9._]+/gu, '').replace(/\.{2,}/gu, '.').replace(/^[._]+/u, ''));

/**
 * Candidate names in the order the scope asks for: from the full name (yasinsahin, yasin.sahin),
 * then meaningful adjective_noun pairs, and only last a base with at most two digits.
 * `random` is injectable for tests. Candidates are valid formats but not checked for availability.
 */
export function usernameCandidates({ fullName = '', email = '', base = '' } = {}, random = Math.random) {
  const words = normalizeUsername(fullName).split(/[^a-z0-9]+/u).filter(Boolean);
  const first = words[0] || '', last = words.length > 1 ? words[words.length - 1] : '';
  const local = String(email).split('@')[0] || '';
  const named = [base, first && last && `${first}${last}`, first && last && `${first}.${last}`, first && last && `${first}_${last}`,
    first && last && `${first[0]}${last}`, first && last && `${last}.${first}`, first, local].filter(Boolean).map(tidy);
  const pairs = [];
  const used = new Set();
  for (let i = 0; pairs.length < 6 && i < 40; i++) {
    const pair = `${ADJECTIVES[Math.floor(random() * ADJECTIVES.length)]}_${NOUNS[Math.floor(random() * NOUNS.length)]}`;
    if (!used.has(pair)) { used.add(pair); pairs.push(pair); }
  }
  const numberedBase = named.find(name => !usernameError(name)) || pairs[0];
  const numbered = Array.from({ length: 6 }, () => clip(`${numberedBase.slice(0, USERNAME_MAX - 2)}${10 + Math.floor(random() * 90)}`));
  return [...new Set([...named, ...pairs, ...numbered])].filter(name => !usernameError(name));
}
