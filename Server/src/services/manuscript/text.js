import Chapter from '../../models/chapter.js';
import { chapterBlocks } from '../../utils/chapterParagraphs.js';
import { hashInput } from '../ai/llmClient.js';
import { splitText } from '../moderation/findings.js';

// Characters in one request. Far below the 100,000 tokens at which a prompt becomes more expensive.
const REQUEST = 60000;
const CHAPTERS = 8;

/** The text to assess: the current chapters, hidden ones included. */
export async function manuscriptOf(book) {
  const source = await Chapter.find({ bookId: book._id, isDeleted: false }).sort({ createdAt: 1, _id: 1 }).select('title content').lean();
  const chapters = source.map(({ title, content }) => ({ title: title || '', lines: chapterBlocks(content).map(block => block.text).filter(Boolean) }))
    .filter(chapter => chapter.lines.length).map((chapter, index) => ({ order: index + 1, ...chapter }));
  return { chapters, contentHash: hashInput(chapters.map(({ title, lines }) => [title, lines])) };
}

/** The whole text cut into requests: short chapters travel together, long ones in several pieces. */
export function manuscriptParts(chapters) {
  const parts = [];
  let size = Infinity;
  for (const { order, title, lines } of chapters) {
    for (const text of splitText(lines.join('\n'), REQUEST)) {
      if (size + text.length > REQUEST || parts.at(-1).length >= CHAPTERS) { parts.push([]); size = 0; }
      parts.at(-1).push({ chapter: order, title, text });
      size += text.length;
    }
  }
  return parts;
}
