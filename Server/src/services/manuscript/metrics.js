const WORD = /[\p{L}\p{N}]+(?:['’][\p{L}]+)*/gu;
const VOWEL = /[aeıioöuüâîû]/gu;
const WINDOW = 500;
const lower = text => text.toLocaleLowerCase('tr-TR');
const round = (value, digits = 2) => Number(value.toFixed(digits));
export const wordsOf = text => text.match(WORD) || [];
export const PAGE_WORDS = 250;

/** Words spoken by characters: lines opened by a dash, or text between quotation marks. */
function spokenWords(line) {
  if (/^\s*[-–—]\s*\S/u.test(line)) return wordsOf(line).length;
  return [...line.matchAll(/["“«][^"“”«»]{2,}?["”»]/gu)].reduce((sum, [quote]) => sum + wordsOf(quote).length, 0);
}

/** Different words per window of 500, averaged. A plain ratio would fall with the length of the book. */
function lexicalDiversity(words) {
  if (words.length <= WINDOW) return new Set(words).size / words.length;
  let sum = 0, windows = 0;
  for (let start = 0; start + WINDOW <= words.length; start += WINDOW) { sum += new Set(words.slice(start, start + WINDOW)).size / WINDOW; windows++; }
  return sum / windows;
}

/**
 * Numbers that need no model. `readability` is Ateşman's formula for Turkish (1997): 90-100 very easy, 70-89 easy,
 * 50-69 medium, 30-49 hard, below 30 very hard.
 */
export function manuscriptMetrics(chapters) {
  const lines = chapters.flatMap(chapter => chapter.lines), text = lines.join('\n');
  const words = wordsOf(text).map(lower), total = words.length;
  const sentences = Math.max(1, lines.flatMap(line => line.split(/[.!?…]+(?=\s|["”»']|$)/u)).filter(part => wordsOf(part).length).length);
  if (!total) return { words: 0, chapters: chapters.length, estimatedPages: 0, averageSentenceWords: 0, readability: 0, dialogueRatio: 0, lexicalDiversity: 0 };
  const syllables = words.reduce((sum, word) => sum + Math.max(1, word.match(VOWEL)?.length || 0), 0);
  return {
    words: total, chapters: chapters.length, estimatedPages: Math.ceil(total / PAGE_WORDS), averageSentenceWords: round(total / sentences, 1),
    readability: Math.round(Math.min(100, Math.max(0, 198.825 - 40.175 * syllables / total - 2.61 * total / sentences))),
    dialogueRatio: round(lines.reduce((sum, line) => sum + spokenWords(line), 0) / total), lexicalDiversity: round(lexicalDiversity(words)),
  };
}
