import { joinedMonth } from './profileCard';

test('the join stamp shows the Turkish month and year', () => {
  expect(joinedMonth('2026-11-03T10:00:00.000Z')).toBe('Kasım 2026');
  expect(joinedMonth(String(Date.UTC(2025, 0, 15)))).toBe('Ocak 2025');
  expect(joinedMonth(Date.UTC(2024, 7, 20))).toBe('Ağustos 2024');
});

test('missing or unreadable dates produce no stamp', () => {
  expect(joinedMonth(undefined)).toBe('');
  expect(joinedMonth('')).toBe('');
  expect(joinedMonth('dün')).toBe('');
});
