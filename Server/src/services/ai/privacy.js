import { maskPersonalInfo } from '../moderation/personalInfo.js';

// Anything shaped like an identity number, IBAN or phone is hidden here even when its check digits are wrong:
// a needless mask costs nothing, a number with a typo in it is still personal.
const SHAPES = [
  [/(?<![\p{L}\d])TR(?:[\s.-]?\d){24}(?!\d)/giu, '[IBAN gizlendi]'],
  [/(?<!\d)\d{11}(?!\d)/gu, '[numara gizlendi]'],
  [/(?<!\d)(?:\+|00)\d(?:[\s().-]*\d){8,14}(?!\d)/gu, '[telefon gizlendi]'],
];
const MENTION = /(?<![\p{L}\p{N}_.-])@[\p{L}\p{N}_](?:[\p{L}\p{N}_.-]*[\p{L}\p{N}_])?/gu;

export function maskText(input) {
  let text = maskPersonalInfo(String(input).normalize('NFC'));
  for (const [shape, mask] of SHAPES) text = text.replace(shape, mask);
  return text.replace(MENTION, '@kullanıcı');
}

/** A copy of the data with every text in it masked. */
export function maskData(value) {
  if (typeof value === 'string') return maskText(value);
  if (Array.isArray(value)) return value.map(maskData);
  if (value && Object.getPrototypeOf(value) === Object.prototype) return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, maskData(item)]));
  if (value === null || ['number', 'boolean'].includes(typeof value)) return value;
  // Documents, ids and dates could carry a person along; callers pick the fields they need.
  throw new Error('Only plain data can be sent to a model.');
}
