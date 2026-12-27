import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useMutation, useQuery } from '@apollo/client';
import NotebookPage from './index';
import * as docs from '../../graphql/readerPackage';
import { downloadFile, saveBlob } from '../../components/BookExport/download';
import { renderShareCard } from '../../utils/shareCard';
import { press, refusal, settle, type } from '../../components/Publishing/testKit';

jest.mock('@apollo/client', () => ({ ...jest.requireActual('@apollo/client'), useQuery: jest.fn(), useMutation: jest.fn() }));
jest.mock('../../components/Layout/MainLayout', () => ({ MainLayout: ({ children }) => <main>{children}</main> }));
jest.mock('../../components/BookExport/download', () => ({ downloadFile: jest.fn(), saveBlob: jest.fn() }));
jest.mock('../../utils/shareCard', () => ({ SHARE_FORMATS: [{ id: 'story', label: 'Story / Durum' }], renderShareCard: jest.fn() }));
jest.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', username: 'okur' } }) }));

const line = { id: 'n1', source: 'LINE', sourceId: 'l1', text: 'Deniz susunca liman konuşur.', note: '', bookId: 'b1', bookTitle: 'Fener', authorName: 'Ada Yazar', chapterId: 'c1', chapterTitle: 'Liman', collectionIds: ['k1'], collectedAt: '2026-12-20T10:00:00Z' };
let calls, notebook, asked, refetch;
beforeEach(() => {
  calls = new Map(); asked = {}; refetch = jest.fn().mockResolvedValue({});
  downloadFile.mockReset().mockResolvedValue(); saveBlob.mockReset(); renderShareCard.mockReset().mockResolvedValue('blob');
  notebook = { total: 1, page: 1, pages: 1, size: 1, writable: true, items: [line] };
  useQuery.mockImplementation((_, options) => { asked = options.variables; return { data: { notebook, notebookCollections: [{ id: 'k1', name: 'Deniz', count: 1 }, { id: 'k2', name: 'Sabah', count: 0 }] }, refetch }; });
  useMutation.mockImplementation(query => { if (!calls.has(query)) calls.set(query, jest.fn().mockResolvedValue({})); return [calls.get(query), { loading: false }]; });
});
const show = () => render(<MemoryRouter><NotebookPage /></MemoryRouter>);

test('a line shows its book, chapter and collections, and gets a note and another collection', async () => {
  show();
  expect(screen.getByRole('link', { name: 'Fener' })).toHaveAttribute('href', '/book-detail/b1');
  expect(within(screen.getByRole('list', { name: 'Koleksiyonlar' })).getAllByRole('listitem').map(item => item.textContent)).toEqual(['Deniz']);
  await press(/^Notu düzenle/); type('Notun', '  Yeniden oku ');
  fireEvent.click(screen.getByRole('checkbox', { name: 'Sabah' })); await press('Kaydet');
  expect(calls.get(docs.SAVE_NOTEBOOK_ENTRY)).toHaveBeenCalledWith({ variables: { source: 'LINE', sourceId: 'l1', note: 'Yeniden oku', collectionIds: ['k1', 'k2'] } });
  expect(refetch).toHaveBeenCalled(); expect(screen.queryByLabelText('Notun')).toBeNull();
});
test('search waits for the reader to stop typing; the filters start again on the first page', async () => {
  jest.useFakeTimers(); show();
  type('Defterde ara', 'liman'); expect(asked.search).toBeNull();
  act(() => { jest.advanceTimersByTime(300); }); expect(asked).toMatchObject({ search: 'liman', page: 1 });
  type('Göster', 'QUOTE'); expect(asked.source).toBe('QUOTE');
  fireEvent.click(screen.getByRole('button', { name: 'Deniz (1)' })); expect(asked.collectionId).toBe('k1');
  jest.useRealTimers();
});
test('the notebook is downloaded as PDF or Markdown, and one line as a picture', async () => {
  show();
  await press('PDF indir'); expect(downloadFile).toHaveBeenLastCalledWith('/api/notebook/export?format=pdf', 'okur-defterim.pdf');
  await press('Deniz (1)'); await press('Markdown indir'); expect(downloadFile).toHaveBeenLastCalledWith('/api/notebook/export?format=md&collectionId=k1', 'okur-defterim.md');
  await press(/görselini indir/);
  expect(renderShareCard).toHaveBeenCalledWith(expect.objectContaining({ scene: 'alinti', heading: 'Fener', text: line.text, username: 'okur' }), expect.objectContaining({ id: 'story' }));
  expect(saveBlob).toHaveBeenCalledWith('blob', 'betik-alinti-story.jpg');
});
test('taking a line out asks first', async () => {
  show(); await press(/^Defterden çıkar/); expect(calls.get(docs.REMOVE_NOTEBOOK_ENTRY)).not.toHaveBeenCalled();
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Çıkar' })); await settle();
  expect(calls.get(docs.REMOVE_NOTEBOOK_ENTRY)).toHaveBeenCalledWith({ variables: { id: 'n1' } });
});
test('collections are made, renamed and deleted', async () => {
  show(); await press('Yeni koleksiyon'); type(/Koleksiyonun adı/, ' Yolculuk '); await press('Kaydet');
  expect(calls.get(docs.SAVE_NOTEBOOK_COLLECTION)).toHaveBeenLastCalledWith({ variables: { id: undefined, name: 'Yolculuk' } });
  await press('Deniz (1)'); await press('Koleksiyonu sil'); await press('Sil');
  expect(calls.get(docs.DELETE_NOTEBOOK_COLLECTION)).toHaveBeenCalledWith({ variables: { id: 'k1' } }); expect(asked.collectionId).toBeNull();
});
test('after the package ends the notebook is read and downloaded, but not changed', () => {
  notebook.writable = false; show();
  expect(screen.getByRole('complementary', { name: 'Paket gerekiyor' })).toHaveTextContent('okuyabilir ve indirebilirsin');
  expect(screen.getByText(line.text)).toBeInTheDocument(); expect(screen.getByRole('button', { name: 'PDF indir' })).toBeEnabled();
  expect(screen.queryByRole('button', { name: /düzenle|Yeni koleksiyon/ })).toBeNull();
  expect(screen.getByRole('button', { name: /^Defterden çıkar/ })).toBeEnabled();
});
test('without the package and without lines there is only the package card', () => {
  Object.assign(notebook, { writable: false, size: 0, total: 0, items: [] }); show();
  expect(screen.getByRole('link', { name: 'Paketlere bak' })).toBeInTheDocument(); expect(screen.queryByLabelText('Defterde ara')).toBeNull();
});
test('a refusal while saving becomes the package card', async () => {
  show(); calls.get(docs.SAVE_NOTEBOOK_ENTRY).mockRejectedValue(refusal('ENTITLEMENT_REQUIRED', { entitlement: 'READER_QUOTE_NOTEBOOK', plans: ['READER', 'BUNDLE'] }));
  await press(/^Notu düzenle/); await press('Kaydet'); expect(screen.getByRole('complementary', { name: 'Paket gerekiyor' })).toBeInTheDocument();
});
