import Book from '../../models/book.js';
import Genre from '../../models/genre.js';

const STOP = new Set('bir ve ile bu şu da de ki mi için gibi daha çok en ne ya her o ama ancak olan olarak kitap roman yazar hikaye hikâye öykü eser adlı kadar sonra önce'.split(' '));
// Turkish adds its endings to the word: the first five letters are a simple stem that works well for search.
const terms = text => (String(text || '').toLocaleLowerCase('tr-TR').match(/[\p{L}\p{N}]{2,}/gu) || []).filter(word => !STOP.has(word)).map(word => word.slice(0, 5));

/** Okapi BM25 over documents of plain text. Returns the index and score of every document that shares a term. */
export function rankByText(documents, query, { k1 = 1.5, b = 0.75 } = {}) {
  const lists = documents.map(terms), average = lists.reduce((sum, list) => sum + list.length, 0) / (lists.length || 1) || 1;
  const wanted = [...new Set(terms(query))], seenIn = new Map(wanted.map(term => [term, 0]));
  const counts = lists.map(list => {
    const count = new Map();
    for (const term of list) if (seenIn.has(term)) count.set(term, (count.get(term) || 0) + 1);
    for (const term of count.keys()) seenIn.set(term, seenIn.get(term) + 1);
    return count;
  });
  return counts.map((count, index) => ({ index, score: [...count].reduce((sum, [term, times]) => {
    const found = seenIn.get(term), rarity = Math.log(1 + (documents.length - found + 0.5) / (found + 0.5));
    return sum + rarity * times * (k1 + 1) / (times + k1 * (1 - b + b * lists[index].length / average));
  }, 0) })).filter(item => item.score > 0).sort((a, z) => z.score - a.score || a.index - z.index);
}

/**
 * Printed books of the catalogue that resemble a manuscript. The one place to change for another way of searching,
 * such as embeddings: it takes a description and returns `[{ bookId, title, author, reason }]`.
 */
export async function findComparableTitles({ description, genreIds, genreNames, limit = 5 }) {
  const books = await Book.find({ kind: 'PRINTED', isDeleted: false, publicationStatus: 'APPROVED' }).select('title description printedAuthor genreIds').lean();
  const names = new Map((await Genre.find().select('name').lean()).map(genre => [String(genre._id), genre.name]));
  const genresOf = book => (book.genreIds || []).map(String);
  const documents = books.map(book => `${book.title} ${genresOf(book).map(id => names.get(id)).join(' ')} ${book.description}`);
  return rankByText(documents, `${genreNames.join(' ')} ${description}`).slice(0, limit).map(({ index }) => {
    const book = books[index], shared = genresOf(book).filter(id => genreIds.map(String).includes(id)).map(id => names.get(id));
    return { bookId: String(book._id), title: book.title, author: book.printedAuthor || '', reason: shared.length ? `Ortak tür: ${shared.join(', ')}` : 'Konu ve anlatım benzerliği' };
  });
}
