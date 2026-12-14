import React, { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useQuery } from '@apollo/client';
import UsernameField from '.';
import { CHECK_USERNAME_AVAILABILITY } from '../../../graphql/queries/user';
import { normalizeUsername, usernameFormatError } from '../../../utils/username';

jest.mock('@apollo/client', () => ({ ...jest.requireActual('@apollo/client'), useQuery: jest.fn() }));

let answers;
beforeEach(() => {
  jest.useFakeTimers();
  answers = {};
  useQuery.mockImplementation((query, { variables, skip }) => {
    if (query !== CHECK_USERNAME_AVAILABILITY) throw new Error('unexpected query');
    return { data: skip ? undefined : { checkUsernameAvailability: answers[variables.username] }, loading: false };
  });
});
afterEach(() => jest.useRealTimers());

function Harness(props) {
  const [value, setValue] = useState(props.initial || '');
  return <UsernameField value={value} onChange={setValue} {...props} />;
}
const type = value => {
  fireEvent.change(screen.getByLabelText(/Kullanıcı adı/), { target: { value } });
  act(() => { jest.advanceTimersByTime(500); });
};

test('the browser applies the same normalization and format rules as the server', () => {
  expect(normalizeUsername('  Yasin.ŞAHİN ')).toBe('yasin.sahin');
  expect(usernameFormatError('ab')).toMatch('3–20');
  expect(usernameFormatError('yasin-sahin')).toMatch('küçük harf');
  expect(usernameFormatError('yasin..sahin')).toMatch('art arda');
  expect(usernameFormatError('yasin.sahin')).toBeNull();
});

test('a free name is confirmed after the pause and the saved form is previewed', () => {
  answers['yasin.sahin'] = { username: 'yasin.sahin', available: true, reason: null, suggestions: [] };
  const onStatusChange = jest.fn();
  render(<Harness fullName="Yasin Şahin" onStatusChange={onStatusChange} />);
  fireEvent.change(screen.getByLabelText(/Kullanıcı adı/), { target: { value: 'Yasin.Şahin' } });
  expect(screen.getByRole('status')).toHaveTextContent('Kontrol ediliyor…');
  act(() => { jest.advanceTimersByTime(500); });
  expect(useQuery).toHaveBeenLastCalledWith(CHECK_USERNAME_AVAILABILITY, expect.objectContaining({ variables: { username: 'yasin.sahin', fullName: 'Yasin Şahin' }, skip: false }));
  expect(screen.getByRole('status')).toHaveTextContent('@yasin.sahin müsait.');
  expect(screen.getByText(/Kaydedilecek ad:/)).toHaveTextContent('@yasin.sahin');
  expect(onStatusChange).toHaveBeenLastCalledWith('available');
});

test('a taken name explains why and offers suggestions that fill the field', () => {
  answers.deniz = { username: 'deniz', available: false, reason: 'Bu kullanıcı adı alınmış.', suggestions: ['deniz.kaya', 'sessiz_kalem', 'deniz42'] };
  answers['sessiz_kalem'] = { username: 'sessiz_kalem', available: true, reason: null, suggestions: [] };
  render(<Harness fullName="Deniz Kaya" />);
  type('deniz');
  expect(screen.getByRole('status')).toHaveTextContent('Bu kullanıcı adı alınmış.');
  expect(screen.getByLabelText(/Kullanıcı adı/)).toHaveAttribute('aria-invalid', 'true');
  const group = screen.getByRole('group', { name: 'Önerilen kullanıcı adları' });
  expect(group).toHaveTextContent('@deniz.kaya');
  fireEvent.click(screen.getByRole('button', { name: '@sessiz_kalem' }));
  act(() => { jest.advanceTimersByTime(500); });
  expect(screen.getByLabelText(/Kullanıcı adı/)).toHaveValue('sessiz_kalem');
  expect(screen.getByRole('status')).toHaveTextContent('@sessiz_kalem müsait.');
});

test('format problems show at once without asking the server', () => {
  render(<Harness />);
  type('ya');
  expect(screen.getByRole('status')).toHaveTextContent('3–20 karakter olmalı');
  expect(useQuery).toHaveBeenLastCalledWith(CHECK_USERNAME_AVAILABILITY, expect.objectContaining({ skip: true }));
});

test('on the profile an unchanged legacy name is left alone and the 30-day limit locks the field', () => {
  const { unmount } = render(<Harness initial="Eski-Ad" currentUsername="Eski-Ad" />);
  expect(screen.getByRole('status')).toBeEmptyDOMElement();
  expect(useQuery).toHaveBeenLastCalledWith(CHECK_USERNAME_AVAILABILITY, expect.objectContaining({ skip: true }));
  unmount();
  render(<Harness initial="okur" currentUsername="okur" changeAvailableAt="2099-03-05T10:00:00.000Z" />);
  expect(screen.getByLabelText(/Kullanıcı adı/)).toBeDisabled();
  expect(screen.getByText(/30 günde bir değiştirebilirsin/)).toHaveTextContent('Bir sonraki değişiklik: 5 Mart 2099.');
});

test('a locked field never shows an endless "Kontrol ediliyor…" for a name that differs from the current one', () => {
  render(<Harness initial="yenisim" currentUsername="eskisim" changeAvailableAt={new Date(Date.now() + 86400000).toISOString()} />);
  act(() => { jest.advanceTimersByTime(600); });
  expect(screen.queryByText('Kontrol ediliyor…')).not.toBeInTheDocument();
});

test('a null fullName from a caller does not crash the field', () => {
  expect(() => render(<Harness initial="" fullName={null} />)).not.toThrow();
});
