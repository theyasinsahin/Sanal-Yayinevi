import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import PrivateDetails from './PrivateDetails';
import { CONFIRM_EMAIL_CODE, REQUEST_EMAIL_CODE, UPDATE_BIRTH_DATE } from '../../../graphql/mutations/user';
import { MY_ACCOUNT } from '../../../graphql/queries/user';

const me = { __typename: 'User', id: 'u1', isVerified: true, birthDate: '2000-01-01', birthDateNeeded: true, canCorrectBirthDate: true };
const showToast = jest.fn();
beforeEach(() => showToast.mockReset());
const show = (account, mocks = []) => render(<MockedProvider mocks={[{ request: { query: MY_ACCOUNT }, result: { data: { me: account } } }, ...mocks]}><PrivateDetails showToast={showToast} /></MockedProvider>);
const save = (birthDate, canCorrectBirthDate) => ({ request: { query: UPDATE_BIRTH_DATE, variables: { birthDate } }, result: { data: { updateBirthDate: { __typename: 'User', id: 'u1', birthDate, birthDateNeeded: false, canCorrectBirthDate } } } });

test('the date Betik filled in is not shown as the member\'s own; the given one can be corrected once', async () => {
  show(me, [save('1990-05-20', true), save('1991-05-20', false)]);
  const field = await screen.findByLabelText(/^Doğum tarihin/);
  expect(field).toHaveValue('');
  fireEvent.change(field, { target: { value: '1990-05-20' } });
  fireEvent.click(screen.getByRole('button', { name: 'Doğum tarihini kaydet' }));
  expect(await screen.findByText(/bir kez düzeltebilirsin/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText(/^Doğum tarihin/), { target: { value: '1991-05-20' } });
  fireEvent.click(screen.getByRole('button', { name: 'Doğum tarihini kaydet' }));
  expect(await screen.findByText(/destek ekibine yaz/)).toBeInTheDocument();
  expect(screen.getByLabelText(/^Doğum tarihin/)).toBeDisabled();
});

test('a changed address is verified with a code', async () => {
  show({ ...me, isVerified: false }, [{ request: { query: REQUEST_EMAIL_CODE }, result: { data: { requestEmailCode: { __typename: 'Status', code: 200, message: 'ok' } } } }, { request: { query: CONFIRM_EMAIL_CODE, variables: { code: '123456' } }, result: { data: { confirmEmailCode: { __typename: 'User', id: 'u1', isVerified: true } } } }]);
  fireEvent.click(await screen.findByRole('button', { name: 'Kod gönder' }));
  fireEvent.change(await screen.findByLabelText('Doğrulama kodu'), { target: { value: '123456' } });
  fireEvent.click(screen.getByRole('button', { name: 'Doğrula' }));
  await waitFor(() => expect(screen.queryByText(/henüz doğrulanmadı/)).not.toBeInTheDocument());
  expect(showToast).toHaveBeenCalledWith('E-posta adresin doğrulandı.', 'success');
});
