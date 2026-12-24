// Finds personal details in user text so they can be masked before they are published or sent anywhere.
const digitsOf = value => value.replace(/\D/gu, '');

export function isTurkishId(value) {
  if (!/^[1-9]\d{10}$/u.test(value)) return false;
  const d = [...value].map(Number);
  const odd = d[0] + d[2] + d[4] + d[6] + d[8], even = d[1] + d[3] + d[5] + d[7];
  return ((odd * 7 - even) % 10 + 10) % 10 === d[9] && (odd + even + d[9]) % 10 === d[10];
}

export function isTurkishIban(value) {
  const iban = value.replace(/[\s.-]/gu, '').toUpperCase();
  if (!/^TR\d{24}$/u.test(iban)) return false;
  let rest = 0;
  for (const digit of `${iban.slice(4)}2927${iban.slice(2, 4)}`) rest = (rest * 10 + Number(digit)) % 97;
  return rest === 1;
}

export const PERSONAL_INFO_LABELS = { IBAN: 'IBAN', EMAIL: 'e-posta adresi', TC_ID: 'TC kimlik numarası', PHONE: 'telefon numarası', ADDRESS: 'açık adres' };
const MASKS = { IBAN: '[IBAN gizlendi]', EMAIL: '[e-posta gizlendi]', TC_ID: '[TC kimlik no gizlendi]', PHONE: '[telefon gizlendi]', ADDRESS: '[adres gizlendi]' };

const STREET = '(?:sokak|sokağı|sok\\.|sk\\.|cadde|caddesi|cad\\.|cd\\.|bulvarı|blv\\.)';
// Every expression starts at a boundary and repeats a bounded number of times: these run while a text is being saved.
// Longest, most certain kinds first: a later kind never claims characters an earlier one already took.
const detectors = [
  { type: 'IBAN', expression: /(?<![\p{L}\d])TR(?:[\s.-]?\d){24}(?!\d)/giu, valid: isTurkishIban },
  { type: 'EMAIL', expression: /(?<![\p{L}\d._%+-])[\p{L}\d._%+-]{1,64}(?:@|\s?[[(]\s?at\s?[\])]\s?)[\p{L}\d-]+(?:\.[\p{L}\d-]+)*\.\p{L}{2,}/giu },
  { type: 'TC_ID', expression: /(?<!\d)[1-9]\d{10}(?!\d)|(?<!\d)[1-9]\d{2}([ .-])\d{3}\1\d{3}\1\d{2}(?!\d)/gu, valid: value => isTurkishId(digitsOf(value)) },
  { type: 'PHONE', expression: /(?<!\d|\d[-.])(?:\+?90[\s.-]?|0[\s.-]?)?\(?5\d{2}\)?[\s.-]?\d{3}[\s.-]?\d{2}[\s.-]?\d{2}(?!\d|[-.]\d)/gu },
  { type: 'ADDRESS', expression: new RegExp(`(?<![\\p{L}\\d])(?:[\\p{L}\\d]{1,40}\\s+(?:mahallesi|mah\\.|mh\\.)[\\s,]+)?(?:[\\p{L}\\d]{1,40}\\s+){1,3}${STREET}[\\s,]*(?:no|numara|kapı)\\s*[.:]?\\s*\\d+(?:\\s*/\\s*\\d+)?(?:[\\s,]*(?:kat|daire|d\\.?|k\\.?)\\s*[.:]?\\s*\\d+)*`, 'giu') },
];

// Same length as the input, so positions stay valid.
const plainDigits = text => text.replace(/[\uff10-\uff19]/gu, char => String.fromCharCode(char.charCodeAt(0) - 0xfee0));

/** Personal details as { type, start, end }, in text order and never overlapping. */
export function findPersonalInfo(input, { types } = {}) {
  const text = plainDigits(String(input ?? '')), found = [];
  for (const { type, expression, valid } of detectors) {
    if (types && !types.includes(type)) continue;
    for (const match of text.matchAll(expression)) {
      if (valid && !valid(match[0])) continue;
      const start = match.index, end = start + match[0].length;
      if (!found.some(item => start < item.end && end > item.start)) found.push({ type, start, end });
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

export function maskPersonalInfo(input, options) {
  const text = String(input ?? '');
  let result = '', from = 0;
  for (const { type, start, end } of findPersonalInfo(text, options)) { result += text.slice(from, start) + MASKS[type]; from = end; }
  return result + text.slice(from);
}
