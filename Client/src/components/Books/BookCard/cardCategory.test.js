import { cardCategory } from './cardCategory';

test('shows only the first active genre', () => {
  expect(cardCategory({ genres: [{ name: 'Eski', isActive: false }, { name: 'Roman', isActive: true }, { name: 'Öykü', isActive: true }] })).toBe('Roman');
});
test('hides the category when the query provides no active genre', () => {
  expect(cardCategory({ format: 'NOVEL' })).toBeNull();
  expect(cardCategory({ genres: [{ name: 'Roman', isActive: false }] })).toBeNull();
});test('strips catalog emoji from the genre label', () => {
  expect(cardCategory({ genres: [{ name: '🐉 Fantastik', isActive: true }] })).toBe('Fantastik');
  expect(cardCategory({ genres: [{ name: '✨', isActive: true }] })).toBeNull();
});
