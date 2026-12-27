import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useMutation, useQuery } from '@apollo/client';
import BookExport from './index';
import { BOOK_EXPORTS } from '../../graphql/bookExport';
import { API_URL } from '../../config/api';

jest.mock('@apollo/client', () => ({ ...jest.requireActual('@apollo/client'), useQuery: jest.fn(), useMutation: jest.fn() }));

let request, files, rights, refetch;
const book = { id: 'b1', title: 'Fener', chapters: [{ id: 'c1', isHidden: false }, { id: 'c2', isHidden: true }] };
const file = values => ({ id: 'e1', format: 'PDF', state: 'READY', failure: null, includeHidden: false, sizeBytes: 410000, pages: 151, omittedPictures: 0, missingCharacters: [], createdAt: '2026-12-26T10:00:00Z', expiresAt: '2027-01-02T10:00:00Z', ...values });
beforeEach(() => {
  [request, refetch, files, rights] = [jest.fn().mockResolvedValue({}), jest.fn().mockResolvedValue({}), [], undefined];
  useQuery.mockImplementation(query => (query === BOOK_EXPORTS ? { data: { bookExports: files }, refetch } : { data: rights && { me: { id: 'u1', entitlements: rights } } }));
  useMutation.mockImplementation(() => [request]);
  localStorage.setItem('token', 'app-token');
  URL.createObjectURL = jest.fn().mockReturnValue('blob:file'); URL.revokeObjectURL = jest.fn();
});
afterEach(() => { localStorage.clear(); delete global.fetch; });
const show = () => render(<MemoryRouter><BookExport book={book} /></MemoryRouter>);
const settle = async () => { await act(async () => { for (let i = 0; i < 15; i++) await Promise.resolve(); }); };
const press = async name => { fireEvent.click(screen.getByRole('button', { name })); await settle(); };
const refusal = { code: 'ENTITLEMENT_REQUIRED', entitlement: 'AUTHOR_PRINT_EXPORT', plans: ['AUTHOR', 'BUNDLE'] };

test('asks for a format, with the hidden chapters only when wanted', async () => {
  show();
  await press('PDF hazırla');
  expect(request).toHaveBeenLastCalledWith({ variables: { bookId: 'b1', format: 'PDF', includeHidden: false } });
  fireEvent.click(screen.getByRole('checkbox', { name: 'Gizli bölümleri de ekle' }));
  await press('EPUB hazırla');
  expect(request).toHaveBeenLastCalledWith({ variables: { bookId: 'b1', format: 'EPUB', includeHidden: true } });
});

test('says what could not be carried over and polls only while something is made', () => {
  files = [file({ omittedPictures: 2, missingCharacters: ['😀'] }), file({ id: 'e2', format: 'EPUB', state: 'FAILED', failure: 'CHANGED' })];
  const { unmount } = show();
  expect(screen.getByText(/151 sayfa · 400 KB/)).toBeInTheDocument();
  expect(screen.getByText(/2 resim alınamadı/)).toBeInTheDocument();
  expect(screen.getByText(/😀/)).toBeInTheDocument();
  expect(screen.getByText(/Metin hazırlık sırasında değişti/)).toBeInTheDocument();
  expect(useQuery).toHaveBeenCalledWith(BOOK_EXPORTS, expect.objectContaining({ skip: true, pollInterval: 4000 }));
  unmount(); files = [file({ state: 'RUNNING' })]; show();
  expect(screen.getByText('Hazırlanıyor…')).toBeInTheDocument();
  expect(useQuery).toHaveBeenCalledWith(BOOK_EXPORTS, expect.objectContaining({ skip: false }));
  expect(screen.queryByRole('button', { name: 'İndir' })).not.toBeInTheDocument();
});

test('downloads with the session token, never with an open address', async () => {
  files = [file()];
  global.fetch = jest.fn().mockResolvedValue({ ok: true, blob: async () => new Blob(['pdf']) });
  const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function save() { expect([this.download, this.href]).toEqual(['Fener.pdf', 'blob:file']); });
  show(); await press('İndir');
  expect(fetch).toHaveBeenCalledWith(`${API_URL}/api/exports/e1`, { headers: { Authorization: 'Bearer app-token' } });
  expect(click).toHaveBeenCalledTimes(1);
  click.mockRestore();
});

test('a missing package shows its card, known beforehand or from the refusal', async () => {
  rights = [];
  const { unmount } = show();
  expect(screen.getByRole('complementary', { name: 'Paket gerekiyor' })).toHaveTextContent('Yazar ve Betik Yerlisi');
  expect(screen.queryByRole('button', { name: 'PDF hazırla' })).not.toBeInTheDocument();
  unmount(); rights = undefined; files = [file()];
  global.fetch = jest.fn().mockResolvedValue({ ok: false, json: async () => ({ error: refusal.code, message: 'Bu özellik hesabında açık değil.', ...refusal }) });
  show(); await press('İndir');
  expect(screen.getByRole('complementary', { name: 'Paket gerekiyor' })).toBeInTheDocument();
});
