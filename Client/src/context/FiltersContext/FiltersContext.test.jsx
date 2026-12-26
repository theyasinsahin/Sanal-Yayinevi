import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { FiltersProvider, useFilters } from './index';

function Probe() {
  const { filters, updateFilters } = useFilters();
  return <><output>{JSON.stringify(filters)}</output>
    <button onClick={() => updateFilters('sortBy', 'popular')}>Popular</button>
    <button onClick={() => updateFilters('search', 'İpek')}>Search</button>
  </>;
}
const show = () => render(<FiltersProvider><Probe /></FiltersProvider>);
const selected = () => JSON.parse(screen.getByRole('status').textContent);

test('changing one filter keeps the others', () => {
  show(); fireEvent.click(screen.getByText('Search')); fireEvent.click(screen.getByText('Popular'));
  expect(selected()).toEqual({ classification: null, sortBy: 'popular', search: 'İpek' });
});
