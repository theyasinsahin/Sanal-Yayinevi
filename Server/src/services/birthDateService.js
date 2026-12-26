// Birth dates are private: they leave the server only towards their owner. Everything else asks isAdult().
import { fail } from '../utils/serviceGuards.js';

export const MIN_AGE = 13;
export const ADULT_AGE = 18;
const MAX_AGE = 120;
/** Given to accounts from before birth dates were asked; marked DEFAULT so the real one can be asked later. */
export const DEFAULT_BIRTH_DATE = '2000-01-01';

const MESSAGES = { FORMAT: 'Doğum tarihini gün, ay ve yıl olarak gir.', INVALID: 'Geçerli bir doğum tarihi gir.', TOO_YOUNG: `Betik’e kayıt olmak için en az ${MIN_AGE} yaşında olmalısın.` };
export const birthDateMessages = Object.values(MESSAGES);

const today = now => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(now);
/** Full years on the calendar in Türkiye. 29 February counts as 1 March in other years. */
export function ageOf(birthDate, now = new Date()) {
  const [year, month, day] = birthDate.split('-').map(Number), [thisYear, thisMonth, thisDay] = today(now).split('-').map(Number);
  return thisYear - year - (thisMonth < month || (thisMonth === month && thisDay < day) ? 1 : 0);
}
export function parseBirthDate(value, now = new Date()) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw fail(MESSAGES.FORMAT);
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value || value > today(now) || ageOf(value, now) > MAX_AGE) throw fail(MESSAGES.INVALID);
  if (ageOf(value, now) < MIN_AGE) throw fail(MESSAGES.TOO_YOUNG);
  return value;
}
/** Unknown counts as not adult. */
export const isAdult = (user, now = new Date()) => Boolean(user?.birthDate) && ageOf(user.birthDate, now) >= ADULT_AGE;
/** True while the stored date is the one given to old accounts, or missing. */
export const birthDateNeeded = user => user?.birthDateSource !== 'USER';

/** For steps that depend on the real age, such as buying: a given date first, then 18 years. */
export function requireAdult(user, message = 'Paket almak için 18 yaşını doldurmuş olmalısın.', now = new Date()) {
  if (birthDateNeeded(user)) throw fail('Devam etmek için doğum tarihini gir.', 'BIRTH_DATE_REQUIRED');
  if (!isAdult(user, now)) throw fail(message, 'ADULT_REQUIRED');
}
