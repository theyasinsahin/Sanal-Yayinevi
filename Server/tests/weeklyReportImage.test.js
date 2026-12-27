import { loadImage } from '@napi-rs/canvas';
import { weekLabel, weeklyReportImage } from '../src/services/recapImage.js';

const weekStart = new Date('2027-01-25T00:00:00+03:00');
const data = { minutes: 12345, books: 3, chapters: 12, activeDays: 5, points: 1300, genres: [{ name: 'Çok uzun adı olan bir kitap türü ve daha fazlası', minutes: 900 }, { name: 'Şiir', minutes: 1 }], topLine: { text: 'Gizli satır' } };
test('draws a square PNG for a full and for an empty week', async () => {
  for (const values of [data, { ...data, minutes: 0, genres: [] }]) {
    const file = await weeklyReportImage({ data: values, weekStart }), image = await loadImage(file);
    expect([file.subarray(1, 4).toString(), image.width, image.height]).toEqual(['PNG', 1080, 1080]);
    expect(file.length).toBeLessThan(400000);
  }
});
test('the week is named by its first and last day in Istanbul', () => { expect(weekLabel(weekStart)).toBe('25 Ocak – 31 Ocak'); });
