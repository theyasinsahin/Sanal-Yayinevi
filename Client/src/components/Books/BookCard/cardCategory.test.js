import { cardCategory } from './cardCategory';

test('shows only the first active genre', () => {
  expect(cardCategory({ genres: [{ name: 'Eski', isActive: false }, { name: 'Roman', isActive: true }, { name: 'Öykü', isActive: true }] })).toBe('Roman');
});
test('hides the category when the query provides no active genre', () => {
  expect(cardCategory({ format: 'NOVEL' })).toBeNull();
  expect(cardCategory({ genres: [{ name: 'Roman', isActive: false }] })).toBeNull();
});