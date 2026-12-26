// Amounts are whole kuruş everywhere; only these two functions turn them into text and back.
export const money = minor => new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format((minor || 0) / 100);

export function toMinor(value) {
  const input = String(value).replace(',', '.');
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(input)) throw new Error('Tutarı en fazla iki ondalık basamakla girin.');
  const [whole, fraction = ''] = input.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}
