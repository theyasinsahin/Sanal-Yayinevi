import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import GenrePreferenceChoices from './GenrePreferenceChoices';

const genres = [
  { id: '1', name: 'Fantastik', slug: 'fantastik', group: 'FICTION' },
  { id: '2', name: 'Gizem', slug: 'gizem', group: 'FICTION' },
  { id: '3', name: 'Tarif', slug: 'tarif', group: 'KNOWLEDGE' },
];
function Harness({ start = [], valueKey }) {
  const [selected, setSelected] = useState(start);
  return <GenrePreferenceChoices genres={genres} selected={selected} onChange={setSelected} valueKey={valueKey} />;
}

test('the list stays closed until asked and shows what is selected as chips', () => {
  render(<Harness start={['1']} />);
  expect(screen.queryByRole('group', { name: 'Tür ve konular' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Tür ve konu seç/ })).toHaveTextContent('1 seçili');
  expect(screen.getByRole('button', { name: 'Fantastik türünü kaldır' })).toBeInTheDocument();
});

test('choosing in the panel adds a chip and removing the chip clears the choice', () => {
  render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: /Tür ve konu seç/ }));
  expect(screen.getByRole('button', { name: /Tür ve konu seç/ })).toHaveAttribute('aria-expanded', 'true');
  fireEvent.click(screen.getByLabelText('Tarif'));
  expect(screen.getByRole('button', { name: 'Tarif türünü kaldır' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Tarif türünü kaldır' }));
  expect(screen.getByLabelText('Tarif')).not.toBeChecked();
});

test('the search narrows both groups and says when nothing matches', () => {
  render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: /Tür ve konu seç/ }));
  fireEvent.change(screen.getByLabelText('Tür ve konu ara'), { target: { value: 'gi' } });
  expect(screen.getByLabelText('Gizem')).toBeInTheDocument();
  expect(screen.queryByLabelText('Fantastik')).not.toBeInTheDocument();
  expect(screen.getByText('Eşleşen tür yok.')).toBeInTheDocument();
});

test('Escape closes the panel and returns focus to the button, as does a click outside', () => {
  render(<><Harness /><p>dışarısı</p></>);
  const toggle = screen.getByRole('button', { name: /Tür ve konu seç/ });
  fireEvent.click(toggle);
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('group', { name: 'Tür ve konular' })).not.toBeInTheDocument();
  expect(toggle).toHaveFocus();
  fireEvent.click(toggle);
  fireEvent.mouseDown(screen.getByText('dışarısı'));
  expect(screen.queryByRole('group', { name: 'Tür ve konular' })).not.toBeInTheDocument();
});

test('it can select by another key, as the author settings do', () => {
  render(<Harness valueKey="slug" start={['gizem']} />);
  expect(screen.getByRole('button', { name: 'Gizem türünü kaldır' })).toBeInTheDocument();
});
