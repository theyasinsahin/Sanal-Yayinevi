// Mirrors Server/src/utils/usernamePolicy.js for instant feedback. The server stays the authority:
// it also checks reserved names and availability.
export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;

const TURKISH = { ç: 'c', Ç: 'c', ğ: 'g', Ğ: 'g', ı: 'i', I: 'i', İ: 'i', ö: 'o', Ö: 'o', ş: 's', Ş: 's', ü: 'u', Ü: 'u' };

/** Trimmed, Turkish letters converted to their Latin base, other accents dropped, lower case. */
export const normalizeUsername = value => String(value ?? '').trim()
  .replace(/[çÇğĞıIİöÖşŞüÜ]/gu, letter => TURKISH[letter])
  .normalize('NFKD').replace(/\p{M}/gu, '')
  .toLowerCase();

/** A Turkish message for a format problem the browser can see on its own, otherwise null. */
export function usernameFormatError(name) {
  if (!name) return null;
  if (name.length < USERNAME_MIN || name.length > USERNAME_MAX) return `Kullanıcı adı ${USERNAME_MIN}–${USERNAME_MAX} karakter olmalı.`;
  if (!/^[a-z0-9._]+$/u.test(name)) return 'Kullanıcı adında yalnızca küçük harf, rakam, nokta ve alt çizgi kullanılabilir.';
  if (name.startsWith('.') || name.endsWith('.')) return 'Kullanıcı adı nokta ile başlayamaz veya bitemez.';
  if (name.includes('..')) return 'Kullanıcı adında art arda iki nokta olamaz.';
  return null;
}

export const formatChangeDate = value => new Date(value).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Istanbul' });
