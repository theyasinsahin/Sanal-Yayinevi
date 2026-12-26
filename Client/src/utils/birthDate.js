// The server decides (birthDateService); this only tells a visitor early, before a code is sent.
const MIN_AGE = 13;
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());

export function birthDateError(value) {
  if (!value) return 'Doğum tarihini gir.';
  const [year, ...rest] = today().split('-');
  return value > [year - MIN_AGE, ...rest].join('-') ? `Betik’e kayıt olmak için en az ${MIN_AGE} yaşında olmalısın.` : undefined;
}
