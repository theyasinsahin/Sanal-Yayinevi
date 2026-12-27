import { loadImage } from '@napi-rs/canvas';
import { renderRecapImage, yearCards } from '../src/services/recapImage.js';

const data = { minutes: 98765, books: 31, activeDays: 300, longestStreak: 120, badges: [{ name: 'Gizli rozet', icon: '🌙' }], genres: [{ name: 'Roman', minutes: 5000 }, { name: 'Şiir', minutes: 10 }],
  topBooks: [{ title: 'Gizli kitap', minutes: 9 }], topLine: { text: 'Gizli satır' }, quotes: [{ text: 'Gizli alıntı' }], author: { readers: 1200, finished: 340, chapters: 28 } };
const drawn = async card => { const file = await renderRecapImage(card), image = await loadImage(file); return [file.subarray(1, 4).toString(), image.width, image.height, file.length < 400000]; };

test('both cards are square PNGs, also for a quiet year', async () => {
  for (const card of [yearCards.okur({ data, year: 2027 }), yearCards.yazar({ data, year: 2027 }), yearCards.okur({ data: { ...data, minutes: 0, genres: [], badges: [] }, year: 2027 })]) expect(await drawn(card)).toEqual(['PNG', 1080, 1080, true]);
});
test('no line, quote, book or badge name is on a card', () => {
  expect(JSON.stringify([yearCards.okur({ data, year: 2027 }), yearCards.yazar({ data, year: 2027 })])).not.toContain('Gizli');
});
test('there is no author card without enough readers', () => {
  for (const author of [null, { chapters: 4, readers: null, finished: null }]) expect(yearCards.yazar({ data: { ...data, author }, year: 2027 })).toBeNull();
});
