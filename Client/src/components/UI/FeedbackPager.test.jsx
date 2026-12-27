import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Feedback from './Feedback';
import Pager from './Pager';

test('errors are alerts and messages are status lines', () => {
  render(<Feedback error={new Error('Olmadı')} message="Kaydedildi" />);
  expect(screen.getByRole('alert')).toHaveTextContent('Olmadı');
  expect(screen.getByRole('status')).toHaveTextContent('Kaydedildi');
});
test('the pager stops at the first page and at a short page', async () => {
  const setPage = jest.fn();
  const { rerender } = render(<Pager page={1} setPage={setPage} count={20} />);
  expect(screen.getByRole('button', { name: 'Önceki' })).toBeDisabled();
  await userEvent.click(screen.getByRole('button', { name: 'Sonraki' }));
  expect(setPage).toHaveBeenCalledWith(2);
  rerender(<Pager page={2} setPage={setPage} count={7} />);
  expect(screen.getByRole('button', { name: 'Sonraki' })).toBeDisabled();
});
