import React, { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import PersonPicker from './index';
import { SEARCH_FOLLOWED_PEOPLE } from '../../../graphql/userBlock';

const person = (id, username, fullName = '') => ({ __typename: 'PickablePerson', id, username, fullName, profilePicture: '' });
const everyone = [person('1', 'ana', 'Ana Yılmaz'), person('2', 'bora', 'Bora Demir'), person('3', 'can')];
const listing = (search, people) => ({ request: { query: SEARCH_FOLLOWED_PEOPLE, variables: { search, limit: 10 } }, result: { data: { searchFollowedPeople: people } } });

function Harness({ start = [], max, onChange = () => {} }) {
  const [value, setValue] = useState(start);
  return <PersonPicker value={value} max={max} onChange={next => { setValue(next); onChange(next); }} />;
}
const show = (mocks, props) => render(<MockedProvider mocks={mocks} addTypename><Harness {...props} /></MockedProvider>);
beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());
const settle = async () => { await act(async () => { jest.advanceTimersByTime(300); }); };

test('focusing lists the people you follow and clicking one adds a chip', async () => {
  const change = jest.fn();
  show([listing('', everyone)], { onChange: change });
  fireEvent.focus(screen.getByRole('combobox'));
  const option = await screen.findByRole('option', { name: /Ana Yılmaz/ });
  fireEvent.click(option);
  expect(change).toHaveBeenLastCalledWith([{ id: '1', username: 'ana', fullName: 'Ana Yılmaz' }]);
  expect(screen.getByRole('button', { name: 'Ana Yılmaz kişisini kaldır' })).toBeInTheDocument();
  expect(screen.getByText('1 / 10')).toBeInTheDocument();
});

test('typing searches after a short pause, and already chosen people are not offered again', async () => {
  show([listing('', everyone), listing('bo', [everyone[1]]), listing('', everyone)], { start: [{ id: '1', username: 'ana', fullName: 'Ana Yılmaz' }] });
  fireEvent.focus(screen.getByRole('combobox'));
  expect(await screen.findByRole('option', { name: /Bora Demir/ })).toBeInTheDocument();
  expect(screen.queryByRole('option', { name: /Ana Yılmaz/ })).not.toBeInTheDocument();
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'bo' } });
  await settle();
  expect(await screen.findByRole('option', { name: /Bora Demir/ })).toBeInTheDocument();
  expect(screen.queryByRole('option', { name: /Can/ })).not.toBeInTheDocument();
});

test('arrow keys and Enter pick with the keyboard and Backspace removes the last chip', async () => {
  const change = jest.fn();
  show([listing('', everyone)], { onChange: change });
  const box = screen.getByRole('combobox');
  fireEvent.focus(box);
  await screen.findByRole('option', { name: /Ana Yılmaz/ });
  fireEvent.keyDown(box, { key: 'ArrowDown' });
  fireEvent.keyDown(box, { key: 'Enter' });
  expect(change).toHaveBeenLastCalledWith([{ id: '2', username: 'bora', fullName: 'Bora Demir' }]);
  fireEvent.keyDown(box, { key: 'Backspace' });
  expect(change).toHaveBeenLastCalledWith([]);
});

test('the limit stops adding and explains how to continue', () => {
  const chosen = [1, 2, 3].map(index => ({ id: String(index), username: `u${index}`, fullName: `Kişi ${index}` }));
  show([], { start: chosen, max: 3 });
  expect(screen.getByRole('combobox')).toBeDisabled();
  expect(screen.getByRole('status')).toHaveTextContent('En fazla 3 kişi seçebilirsin.');
  fireEvent.click(screen.getByRole('button', { name: 'Kişi 2 kişisini kaldır' }));
  expect(screen.getByRole('combobox')).toBeEnabled();
});

test('it tells you when nobody matches or nobody is followed', async () => {
  show([listing('', []), listing('zz', [])]);
  fireEvent.focus(screen.getByRole('combobox'));
  expect(await screen.findByText('Henüz kimseyi takip etmiyorsun.')).toBeInTheDocument();
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'zz' } });
  await settle();
  expect(await screen.findByText('Takip ettiklerin arasında eşleşen kimse yok.')).toBeInTheDocument();
});

test('Escape closes the list', async () => {
  show([listing('', everyone)]);
  const box = screen.getByRole('combobox');
  fireEvent.focus(box);
  await screen.findByRole('listbox');
  fireEvent.keyDown(box, { key: 'Escape' });
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
});
