import { genreName } from '../../../utils/genreDisplay';

// The card never falls back to formats or inactive genres, and never changes queries.
// Genre names may carry emoji in the catalog; genreName() strips them for the typewriter label.
export function cardCategory(book) {
  const name = genreName(book.genres?.find(genre => genre.isActive)?.name);
  return name || null;
}
