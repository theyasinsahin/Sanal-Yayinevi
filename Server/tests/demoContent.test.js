import { readFileSync } from 'node:fs';
import { normalizeIsbn } from '../src/utils/printedBooks.js';
import * as demo from '../src/data/demoContent.js';

const downloader = readFileSync(new URL('../../docker/fetch-demo-covers.py', import.meta.url), 'utf8');
const files = new Set([...downloader.matchAll(/'([a-z0-9-]+)':\s*\d+/g)].map(match => match[1]));
const paragraphs = text => text.trim().split(/\n\s*\n/u).map(part => part.replace(/\s+/gu, ' ').trim());
const sentences = paragraph => paragraph.split(/(?<=[.!?])\s+(?=[A-ZÇĞİÖŞÜ“])/u);
const users = new Set(demo.people.map(person => person.key));
const books = new Map(demo.books.map(book => [book.key, book]));

describe('local demo content', () => {
  test('every referenced user, book and image exists', () => {
    const image = name => name === null || files.has(name);
    expect(demo.people.every(person => image(person.avatar))).toBe(true);
    expect(demo.books.every(book => files.has(book.cover.replace('/dev-covers/', '').replace('.jpg', '')))).toBe(true);
    expect(demo.sessions.every(session => files.has(session.cover))).toBe(true);
    expect(demo.printedBooks.every(book => files.has(book.cover))).toBe(true);
    const referenced = [
      ...demo.follows.flat(), ...demo.quotes.flatMap(quote => [quote.by, ...quote.likes]), ...demo.comments.flatMap(item => [item.by, ...item.likes, ...item.replies.map(reply => reply.by)]),
      ...demo.sessions.flatMap(session => [session.by, ...session.entries.flatMap(entry => [entry.by, ...entry.likes])]),
      ...demo.conversations.flatMap(item => [...item.between, ...item.messages.map(message => message.by)]), ...demo.notifications.map(item => item.to),
      ...demo.printedReadings.map(([by]) => by), ...demo.books.map(book => book.author),
    ];
    expect(referenced.filter(key => !users.has(key))).toEqual([]);
    expect([...demo.comments.map(item => item.book), ...demo.paragraphComments.map(item => item[0])].filter(key => !books.has(key))).toEqual([]);
  });

  test('quotes and paragraph comments point at real text', () => {
    for (const { at } of demo.quotes) {
      const [key, chapter, paragraph, sentence] = at;
      expect(sentences(paragraphs(books.get(key).chapters[chapter].text)[paragraph] || '')[sentence]).toBeTruthy();
    }
    for (const [key, chapter, paragraph] of demo.paragraphComments) expect(paragraphs(books.get(key).chapters[chapter].text)[paragraph]).toBeTruthy();
    expect(demo.reposts.every(([, original]) => demo.quotes[original])).toBe(true);
  });

  test('demo accounts are clearly fictional and unique', () => {
    expect(demo.demoEmailDomain.endsWith('.test')).toBe(true);
    expect(new Set(demo.people.map(person => person.username)).size).toBe(demo.people.length);
    expect(demo.printedBooks.length).toBeGreaterThanOrEqual(12);
    expect(normalizeIsbn('9786259910000')).toBe('9786259910000');
  });
});
