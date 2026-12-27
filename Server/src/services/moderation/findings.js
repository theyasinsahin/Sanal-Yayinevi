import { settings } from '../../config/aiAndModeration.js';
import { SEVERITIES } from './lexicon.js';

const rank = severity => SEVERITIES.indexOf(severity);
const LABEL_LENGTH = 300;

/** The findings worth keeping, with only those excerpts that really occur in the text. */
export function readFindings(categories, text) {
  return categories.filter(item => rank(item.severity) >= rank('MEDIUM') && item.confidence >= settings.reviewConfidence)
    .map(({ category, severity, confidence, spans }) => ({ category, severity, confidence, spans: spans.filter(span => span.trim() && text.includes(span)).slice(0, 3).map(span => span.slice(0, LABEL_LENGTH)) }));
}
/** Hiding needs a serious finding the model is sure of; signs of harm to children need less certainty. */
export const shouldHold = findings => findings.some(item => rank(item.severity) >= rank('HIGH')
  && (item.confidence >= settings.holdConfidence || item.category === 'MINOR_SAFETY'));
export const priorityFrom = findings => Math.max(1, ...findings.map(item => ({ CRITICAL: 3, HIGH: 2 }[item.severity] || 1)));
// A provider can decline exactly the texts that need a look the most.
export const UNREADABLE = { findings: [{ category: 'OTHER', severity: 'MEDIUM', confidence: 1, spans: [] }], rationale: 'Yapay zekâ sağlayıcısı bu metni değerlendirmeyi reddetti. Bir yönetici okumalı.' };

/** Cuts at spaces, so no word or character is split. */
export function splitText(text, size) {
  const parts = [];
  for (let start = 0; start < text.length;) {
    let end = Math.min(start + size, text.length);
    if (end < text.length) { const space = text.lastIndexOf(' ', end); if (space > start + size / 2) end = space; else if (/[\uD800-\uDBFF]/u.test(text[end - 1])) end--; }
    parts.push(text.slice(start, end));
    start = end;
  }
  return parts;
}
