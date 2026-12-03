// The card never falls back to formats or inactive genres, and never changes queries.
export function cardCategory(book) {
  return book.genres?.find(genre => genre.isActive)?.name || null;
}