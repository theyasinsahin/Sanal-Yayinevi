import React from 'react';
import { render, screen } from '@testing-library/react';
import { useMutation, useQuery } from '@apollo/client';
import PrintInterestButton from './index';
import { press } from '../../Publishing/testKit';

const mockRegistration = jest.fn();
let mockUser;
jest.mock('@apollo/client', () => ({ ...jest.requireActual('@apollo/client'), useQuery: jest.fn(), useMutation: jest.fn() }));
jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('../../../hooks/useRegistration', () => ({ useRegistration: () => mockRegistration, useRestoredRegistration: () => null }));

let save, interest;
beforeEach(() => {
  [save, interest, mockUser] = [jest.fn().mockResolvedValue({}), { count: 0, mine: false }, { id: 'u1' }];
  mockRegistration.mockReset();
  useQuery.mockImplementation(() => ({ data: { getBookById: { id: 'b1', printInterest: interest } } }));
  useMutation.mockImplementation(() => [save, { loading: false }]);
});

test('says that the answer binds nobody and can be taken back', async () => {
  interest = { count: 1240, mine: true };
  render(<PrintInterestButton bookId="b1" />);
  expect(screen.getByText(/1\.240 kişi basılsa alırım dedi/)).toBeInTheDocument();
  expect(screen.getByText(/Ön sipariş değildir, istediğin zaman geri alabilirsin/)).toBeInTheDocument();
  const button = screen.getByRole('button', { name: 'Basılsa alırım' });
  expect(button).toHaveAttribute('aria-pressed', 'true');
  expect(button).toHaveAccessibleDescription(/1\.240 kişi/);
  await press('Basılsa alırım');
  expect(save).toHaveBeenCalledWith({ variables: { bookId: 'b1', interested: false } });
});
test('nothing is shown for a book that cannot have it', () => {
  interest = null;
  const { container } = render(<PrintInterestButton bookId="b1" />);
  expect(container).toBeEmptyDOMElement();
});
test('a visitor is asked to sign up first', async () => {
  mockUser = null; render(<PrintInterestButton bookId="b1" />);
  await press('Basılsa alırım');
  expect(mockRegistration).toHaveBeenCalledWith({ action: 'interest', bookId: 'b1' });
  expect(save).not.toHaveBeenCalled();
});
test('the author sees the number without a button', () => {
  interest = { count: 12, mine: false }; render(<PrintInterestButton bookId="b1" own />);
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  expect(screen.getByText(/12 kişi/)).toBeInTheDocument();
  expect(screen.getByText(/satış ya da ön sipariş değildir/)).toBeInTheDocument();
});
test('a refusal is said aloud', async () => {
  save.mockRejectedValue(new Error('Önce e-posta adresini doğrula.')); render(<PrintInterestButton bookId="b1" />);
  await press('Basılsa alırım');
  expect(screen.getByRole('alert')).toHaveTextContent('Önce e-posta adresini doğrula.');
});
