import { cleanText } from './bookExport/document.js';
import { renderPdf } from './bookExport/pdf.js';

// Whatever a member wrote stays plain text in Markdown too.
const plain = value => cleanText(value).replace(/[\\`*_[\]<>#~|]/gu, '\\$&');
const oneLine = value => plain(value).replace(/\s+/gu, ' ').trim();
const rows = value => plain(value).split(/\r?\n/u).map(row => row.replace(/^(\s*)([-+]|\d+[.)])(?=\s)/u, '$1\\$2'));

export function notebookMarkdown({ title, books }) {
  const parts = [`# ${oneLine(title)}`];
  for (const book of books) {
    parts.push(`## ${oneLine(book.title)}`, ...(book.author ? [`*${oneLine(book.author)}*`] : []));
    for (const entry of book.entries) {
      parts.push(rows(entry.text).map(row => `> ${row}`.trimEnd()).join('\n'), ...(entry.chapterTitle ? [`— ${oneLine(entry.chapterTitle)}`] : []));
      if (entry.note) parts.push(rows(`Notum: ${entry.note}`).join('  \n'));
    }
  }
  return Buffer.from(`${parts.join('\n\n')}\n`);
}

export async function notebookPdf({ title, owner, books }) {
  const runs = (value, style) => cleanText(value).split(/\r?\n/u).flatMap((row, index) => [...(index ? [{ break: true, text: '' }] : []), { text: row, ...style }]);
  const { file } = await renderPdf({ title: cleanText(title), author: cleanText(owner), chapters: books.map(book => ({ title: cleanText(book.title), blocks: [
    ...(book.author ? [{ type: 'text', align: 'center', runs: runs(book.author, { italic: true }) }, { type: 'gap' }] : []),
    ...book.entries.flatMap((entry, index) => [...(index ? [{ type: 'rule' }] : []), { type: 'quote', align: 'left', runs: runs(entry.text) },
      ...(entry.chapterTitle ? [{ type: 'text', align: 'right', runs: runs(entry.chapterTitle, { italic: true }) }] : []),
      ...(entry.note ? [{ type: 'text', align: 'left', runs: runs(entry.note) }] : [])]),
  ] })) });
  return file;
}
