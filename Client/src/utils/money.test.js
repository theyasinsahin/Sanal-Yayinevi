import { money, toMinor } from './money';

test('amounts are read as whole kuruş and never rounded', () => {
  expect(toMinor('12,34')).toBe(1234); expect(toMinor('0.1')).toBe(10); expect(toMinor('250')).toBe(25000);
  ['0.001', '1.234', '-1', '', 'NaN', '1e3'].forEach(value => expect(() => toMinor(value)).toThrow('iki ondalık'));
});
test('amounts are shown in Turkish lira', () => {
  expect(money(123456)).toBe('₺1.234,56'); expect(money(null)).toBe('₺0,00');
});
