import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import SuggestionForm from './index';
import { SEND_SUGGESTION } from '../../../graphql/mutations/community';

let mockUser = null;
jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));
const show = mocks => render(<MockedProvider mocks={mocks} addTypename={false}><SuggestionForm /></MockedProvider>);
const ok = { data: { sendSuggestion: { code: 200, message: 'Önerin Betik ekibine iletildi. Teşekkürler!' } } };
beforeEach(() => { mockUser = null; });

test('a guest sends a category, a message and an optional address', async () => {
  show([{ request: { query: SEND_SUGGESTION, variables: { input: { category: 'BOOK', message: 'Şu kitabı ekleyin lütfen.', website: '', email: 'ben@example.test' } } }, result: ok }]);
  fireEvent.change(screen.getByLabelText('Önerinin konusu'), { target: { value: 'BOOK' } });
  fireEvent.change(screen.getByLabelText('Önerin'), { target: { value: 'Şu kitabı ekleyin lütfen.' } });
  fireEvent.change(screen.getByLabelText(/E-posta \(isteğe bağlı/), { target: { value: 'ben@example.test' } });
  fireEvent.submit(screen.getByRole('form', { name: 'Öneri formu' }));
  expect(await screen.findByRole('status')).toHaveTextContent('Önerin Betik ekibine iletildi.');
  expect(screen.getByLabelText('Önerin')).toHaveValue('');
});

test('a member is not asked for an address', async () => {
  mockUser = { id: 'u1' };
  show([{ request: { query: SEND_SUGGESTION, variables: { input: { category: 'FEATURE', message: 'Karanlık mod olsun.', website: '' } } }, result: ok }]);
  expect(screen.queryByLabelText(/E-posta/)).not.toBeInTheDocument();
  expect(screen.getByText('Yanıtımız hesabına kayıtlı e-posta adresine gelir.')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Önerin'), { target: { value: 'Karanlık mod olsun.' } });
  fireEvent.submit(screen.getByRole('form', { name: 'Öneri formu' }));
  expect(await screen.findByRole('status')).toBeInTheDocument();
});

test('a refused suggestion is reported and keeps the text', async () => {
  show([{ request: { query: SEND_SUGGESTION, variables: { input: { category: 'FEATURE', message: 'Karanlık mod olsun.', website: '' } } }, error: new Error('Çok fazla istek.') }]);
  fireEvent.change(screen.getByLabelText('Önerin'), { target: { value: 'Karanlık mod olsun.' } });
  fireEvent.submit(screen.getByRole('form', { name: 'Öneri formu' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Çok fazla istek.');
  expect(screen.getByLabelText('Önerin')).toHaveValue('Karanlık mod olsun.');
});
