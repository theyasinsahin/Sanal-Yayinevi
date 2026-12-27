import { readFileSync } from 'node:fs';
import { transliterate } from '../../utils/usernamePolicy.js';

const data = JSON.parse(readFileSync(new URL('../../data/moderation/tr-lexicon.json', import.meta.url), 'utf8'));
export const LEXICON_VERSION = data.version;
export const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

const VOWELS = 'aeıioöuü';
const escape = char => char.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
// Every letter may be repeated ("orooospu") and a vowel may be starred out ("s*ktir").
const pattern = term => [...term].map(char => (char === ' ' ? '\\s+' : VOWELS.includes(char) ? `(?:${char}+|\\*+)` : `${escape(char)}+`)).join('');
const lower = value => value.toLocaleLowerCase('tr');

const entries = data.terms;
function compile(list, normalize) {
  if (!list.length) return null;
  const source = list.map((entry, index) => `(?<t${index}>${pattern(normalize(entry.term))}${entry.match === 'prefix' ? '[\\p{L}]*' : ''})`).join('|');
  return { list, expression: new RegExp(`(?<![\\p{L}\\d*])(?:${source})(?![\\p{L}\\d*])`, 'gu') };
}
// Terms that collide with everyday words once Turkish letters are folded ("sık"/"sik", "piç"/"pic") are only
// looked for with their real letters; all others also match when typed without Turkish letters.
const exactMatcher = compile(entries.filter(entry => entry.exactLetters), lower);
const foldedMatcher = compile(entries.filter(entry => !entry.exactLetters), transliterate);
// Everyday words that would fold into a listed term ("şıktır"); removed before folding.
const allowed = data.allow?.length ? new RegExp(`(?<![\\p{L}\\d])(?:${data.allow.map(lower).join('|')})\\p{L}*`, 'gu') : null;

const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', $: 's', '!': 'i', '@': 'a' };
export const clean = text => String(text ?? '').normalize('NFKC').replace(/[\u00ad\u200b-\u200f\u2060\ufeff]/gu, '');
// Only words that already contain a letter are read as leetspeak, so "1453" and "10:45" stay numbers.
const unleet = text => text.replace(/[\p{L}\d$!@]+/gu, word => (/\p{L}/u.test(word)
  ? word.replace(/^@/u, '').replace(/[013457$@]|!(?=\p{L})/gu, char => LEET[char]) : word));
const SEPARATOR = '[\\s.,_\\-+·|/]';
const spelledOut = new RegExp(`(?<![\\p{L}\\d])(?:[\\p{L}\\d$@]${SEPARATOR}{1,3}){2,}[\\p{L}\\d$@](?![\\p{L}\\d])`, 'gu');
// "o r o s p u" and "o.r.o.s.p.u". Short upper-case runs are initials ("A. M. K."), not evasion.
const joinSpelled = text => (text.match(spelledOut) || [])
  .map(run => run.replace(new RegExp(SEPARATOR, 'gu'), ''))
  .filter(word => word.length > 3 || word === lower(word)).join('\n');
// "oros.pu", "sik-tir": a separator glued between letters. The boundary keeps a long unbroken text linear.
const joinInner = text => (text.match(/(?<![\p{L}\d$@])[\p{L}\d$@]+(?:[._\-+·|/][\p{L}\d$@]+)+/gu) || []).map(run => run.replace(/[._\-+·|/]/gu, '')).join('\n');
// "@mk": an at sign standing for the first letter. Mentions keep their own reading in the main view.
const atFirst = text => (text.match(/(?<![\p{L}\d])@\p{L}{2,}/gu) || []).map(word => `a${word.slice(1)}`).join('\n');

function views(text, evasion) {
  const base = clean(text);
  if (!evasion) return [base];
  return [unleet(base), ...[joinSpelled(base), joinInner(base), atFirst(base)].filter(Boolean).map(unleet)];
}

function collect(matcher, text, found) {
  if (!matcher) return;
  matcher.expression.lastIndex = 0;
  for (const match of text.matchAll(matcher.expression)) {
    const index = Object.keys(match.groups).findIndex(name => match.groups[name] !== undefined);
    const entry = matcher.list[index], hit = found.get(entry.term);
    if (hit) hit.count += 1;
    else found.set(entry.term, { term: entry.term, category: entry.category, severity: entry.severity, count: 1, index: match.index });
  }
}

/**
 * Lexicon hits as { term, category, severity, count, index }; the index points into clean(text) when evasion is off. `evasion: false` skips the disguise checks; long fiction uses
 * it, where they would cost time and only add false hits.
 */
export function findLexiconHits(text, { evasion = true } = {}) {
  const found = new Map();
  for (const view of views(text, evasion)) {
    collect(exactMatcher, lower(view), found);
    collect(foldedMatcher, transliterate(allowed ? lower(view).replace(allowed, ' ') : view), found);
  }
  return [...found.values()];
}
