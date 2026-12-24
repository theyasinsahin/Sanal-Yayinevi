import { createHash } from 'node:crypto';
import { GraphQLError } from 'graphql';
import sanitizeHtml from 'sanitize-html';
import { clean, findLexiconHits, SEVERITIES } from './lexicon.js';
import { findPersonalInfo, maskPersonalInfo, PERSONAL_INFO_LABELS } from './personalInfo.js';

export const hashOf = value => createHash('sha256').update(value).digest('hex');
const rank = severity => SEVERITIES.indexOf(severity);
const REJECTION = {
  PROFANITY: 'küfür veya hakaret', HATE: 'nefret söylemi', SEXUAL: 'uygunsuz cinsel içerik',
  MINOR_SAFETY: 'çocukların güvenliğini tehlikeye atan bir ifade', THREAT: 'tehdit', SELF_HARM: 'zarar vermeye yönlendiren bir ifade',
};
const blocked = category => new GraphQLError(`Bu metin ${REJECTION[category] || 'topluluk kurallarına aykırı bir ifade'} içerdiği için yayımlanamadı. Metni düzenleyip yeniden deneyebilirsin.`,
  { extensions: { code: 'CONTENT_BLOCKED', category } });
// Clients that do not know the code still show a message that tells the writer what to do.
const confirmPersonalInfo = types => new GraphQLError(`Kişisel bilgi paylaşmak üzeresin: ${types.map(type => PERSONAL_INFO_LABELS[type]).join(', ')}. Bu bilgiyi metinden çıkar ya da gizlenmiş olarak yayımla.`,
  { extensions: { code: 'PERSONAL_INFO_CONFIRM', types } });

const outcome = (values, hits = []) => {
  const review = hits.filter(hit => rank(hit.severity) >= rank('MEDIUM'));
  return { values, hits: review, decision: review.length ? 'HOLD_FOR_REVIEW' : 'ALLOW', source: 'AUTO_LEXICON',
    categories: [...new Set(review.map(hit => hit.category))] };
};

/**
 * Checks short public texts before they are saved. Rejects clear cases, asks before personal details go public and masks
 * them once the writer has confirmed. `lexiconOnly` names fields that skip the personal information check.
 * Returns { values, decision, source, categories, hits }.
 */
export function screenFields(fields, { maskPersonalInfo: mask = false, lexiconOnly = [] } = {}) {
  const values = {}, hits = [], personal = new Set();
  for (const [name, value] of Object.entries(fields)) {
    values[name] = value;
    if (typeof value !== 'string' || !value) continue;
    hits.push(...findLexiconHits(value).map(hit => ({ ...hit, field: name })));
    if (lexiconOnly.includes(name)) continue;
    const details = findPersonalInfo(value);
    if (details.length && mask) values[name] = maskPersonalInfo(value);
    else details.forEach(detail => personal.add(detail.type));
  }
  const worst = [...hits].sort((a, b) => rank(b.severity) - rank(a.severity))[0];
  if (worst && rank(worst.severity) >= rank('HIGH')) throw blocked(worst.category);
  if (personal.size) throw confirmPersonalInfo([...personal]);
  return outcome(values, hits);
}

const plainText = html => clean(sanitizeHtml(String(html || '').replace(/<\/(?:p|h[1-6]|li|blockquote|div)>|<br\s*\/?>/giu, ' $&'), { allowedTags: [], allowedAttributes: {} }).replace(/&nbsp;/giu, ' '));
// Occurrences in one chapter before a warning is suggested: a single harsh word does not make a harsh book.
const WARNINGS = [['PROFANITY', 'agir-dil', 3], ['VIOLENCE', 'siddet', 4], ['SEXUAL', 'cinsel-icerik', 3], ['SELF_HARM', 'kendine-zarar', 1], ['HATE', 'ayrimcilik', 2]];
// A dictionary cannot tell a character's threat from a real one, so fiction goes to review only for these.
const reviewInFiction = hit => hit.category === 'MINOR_SAFETY' || (hit.category === 'HATE' && rank(hit.severity) >= rank('HIGH'));
const REAL_PERSON_DETAILS = ['TC_ID', 'IBAN', 'PHONE'];

export const chapterPlainText = ({ title = '', content = '' }) => plainText(`${title} \n${content}`);

/**
 * Checks the text of a published chapter. Fiction is never hidden or rejected for its language: the result holds
 * suggested warning slugs and, for the few categories that need a person, a review case.
 */
export function screenChapter(chapter) {
  const text = chapterPlainText(chapter);
  const hits = findLexiconHits(text, { evasion: false });
  if (hits.some(hit => hit.severity === 'CRITICAL')) throw blocked(hits.find(hit => hit.severity === 'CRITICAL').category);
  const total = category => hits.filter(hit => hit.category === category).reduce((sum, hit) => sum + hit.count, 0);
  const warnings = WARNINGS.filter(([category, , least]) => total(category) >= least).map(([, slug]) => slug);
  const review = hits.filter(reviewInFiction), details = findPersonalInfo(text, { types: REAL_PERSON_DETAILS });
  const excerpts = [...review.map(hit => hit.index), ...details.map(detail => detail.start)].sort((a, b) => a - b).slice(0, 5)
    .map(index => text.slice(Math.max(0, index - 180), index + 200).trim());
  return {
    warnings, decision: review.length || details.length ? 'HOLD_FOR_REVIEW' : warnings.length ? 'ALLOW_WITH_WARNING' : 'ALLOW',
    source: review.length ? 'AUTO_LEXICON' : 'AUTO_PII',
    categories: [...new Set([...review.map(hit => hit.category), ...(details.length ? ['PERSONAL_INFO'] : [])])],
    snapshot: excerpts.join('\n…\n'),
    // Autosave changes the text every few seconds; only a change in what was found is worth a new look.
    contentHash: hashOf(JSON.stringify([review.map(hit => hit.term).sort(), details.map(detail => text.slice(detail.start, detail.end)).sort()])),
  };
}
