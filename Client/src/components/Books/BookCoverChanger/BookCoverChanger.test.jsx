import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import BookCoverChanger from './index';
import { UPDATE_BOOK_COVER } from '../../../graphql/mutations/book';

jest.mock('@mui/icons-material', () => ({ AddPhotoAlternate: () => null }));
jest.mock('../../ImageUpload', () => ({ __esModule: true, default: ({ onUploadSuccess, onError, label, chooseCrop }) => <div>
  <span>{label}{chooseCrop ? ' (kırpmalı)' : ''}</span>
  <button type="button" onClick={() => onUploadSuccess('https://res.cloudinary.com/c/image/upload/new.jpg')}>yüklendi</button>
  <button type="button" onClick={() => onError('Görsel yüklenemedi.')}>hata</button>
</div> }));

const book = { id: 'b1', imageUrl: 'https://res.cloudinary.com/c/image/upload/old.jpg' };
const mutation = { request: { query: UPDATE_BOOK_COVER, variables: { bookId: 'b1', imageUrl: 'https://res.cloudinary.com/c/image/upload/new.jpg' } },
  result: { data: { updateBook: { __typename: 'Book', id: 'b1', imageUrl: 'https://res.cloudinary.com/c/image/upload/new.jpg' } } } };

test('a new cover is saved on the book and announced', async () => {
  const toast = jest.fn(), changed = jest.fn();
  render(<MockedProvider mocks={[mutation]}><BookCoverChanger book={book} showToast={toast} onChanged={changed} /></MockedProvider>);
  expect(screen.getByText('Kapağı değiştir (kırpmalı)')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'yüklendi' }));
  await waitFor(() => expect(toast).toHaveBeenCalledWith('Kapak değiştirildi.', 'success'));
  expect(changed).toHaveBeenCalledWith('https://res.cloudinary.com/c/image/upload/new.jpg');
});

test('a refused save and an upload error are shown to the author', async () => {
  const failing = { ...mutation, result: undefined, error: new Error('Yetkiniz yok.') };
  render(<MockedProvider mocks={[failing]}><BookCoverChanger book={book} /></MockedProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'yüklendi' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Yetkiniz yok.');
  fireEvent.click(screen.getByRole('button', { name: 'hata' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Görsel yüklenemedi.');
});
