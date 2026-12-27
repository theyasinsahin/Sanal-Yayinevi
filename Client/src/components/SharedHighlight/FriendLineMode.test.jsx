import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import { MemoryRouter } from 'react-router-dom';
import { useLazyQuery } from '@apollo/client';
import QuotePopup from '../Quote/QuotePopup';
import MutedSendersList from './MutedSendersList';
import { SEARCH_FOLLOWED_PEOPLE } from '../../graphql/userBlock';
import { MY_ENTITLEMENTS } from '../../hooks/useEntitlement';
import { CREATE_SHARED_HIGHLIGHT, GET_MUTED_HIGHLIGHT_SENDERS, UNMUTE_HIGHLIGHT_SENDER } from '../../graphql/sharedHighlight';

let mockUser;
jest.mock('@apollo/client', () => ({ ...jest.requireActual('@apollo/client'), useLazyQuery: jest.fn() }));
jest.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('@mui/icons-material', () => require('../../../test-support/icons.cjs'));

const ana = { id: 'ana', username: 'ana', fullName: 'Ana Yılmaz', profilePicture: '' };
const fixture = () => render(
  <div data-quote-source="">
    <div data-testid="p0" className="paragraph-content" data-paragraph-index="0"><p>Bir varmış bir yokmuş.</p></div>
    <div data-testid="p1" className="paragraph-content" data-paragraph-index="1"><p>Gece <em>uzundu</em> ve kimse uyumuyordu.</p></div>
  </div>,
);
beforeEach(() => {
  mockUser = { id: 'me' };
  useLazyQuery.mockReturnValue([jest.fn().mockResolvedValue({ data: { checkQuoteExists: { exists: false, quote: null } } })]);
});
afterEach(() => { jest.restoreAllMocks(); });

/** The text node and offset that hold character `at` of a block's text, like a browser selection would. */
function place(testId, at) {
  const walker = document.createTreeWalker(screen.getByTestId(testId), NodeFilter.SHOW_TEXT);
  let passed = 0;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (at < passed + node.data.length) return [node, at - passed];
    passed += node.data.length;
  }
  throw new Error(`No text at ${at}`);
}
/** Selects from character `from` of one paragraph to character `to` of another. */
function select([startBlock, from], [endBlock, to]) {
  const range = document.createRange();
  range.setStart(...place(startBlock, from)); range.setEnd(...place(endBlock, to));
  range.getBoundingClientRect = () => ({ left: 10, top: 10, width: 50, bottom: 30 });
  jest.spyOn(window, 'getSelection').mockReturnValue({ toString: () => range.toString(), rangeCount: 1, getRangeAt: () => range, removeAllRanges: jest.fn(), isCollapsed: false });
  fireEvent.mouseUp(document.body);
}
const search = people => ({ request: { query: SEARCH_FOLLOWED_PEOPLE, variables: { search: '', limit: 10 } }, result: { data: { searchFollowedPeople: people } } });
const open = mocks => { fixture(); return render(<MockedProvider mocks={mocks} addTypename={false}><MemoryRouter>
  <QuotePopup bookId="book" chapterId="chapter" chapterTitle="Bölüm" chapterIndex={0} /></MemoryRouter></MockedProvider>); };

test('underlining a selection for friends sends its anchor inside one paragraph', async () => {
  const anchor = { paragraphIndex: 1, start: 5, end: 23, text: 'uzundu ve kimse uy', prefix: 'Gece ', suffix: 'umuyordu.' };
  const create = jest.fn(() => ({ data: { createSharedHighlight: { id: 'l1', mine: true, recipients: [ana] } } }));
  open([search([ana]), { request: { query: CREATE_SHARED_HIGHLIGHT, variables: { chapterId: 'chapter', anchor, recipientIds: ['ana'] } }, result: create }]);
  select(['p1', 5], ['p1', 23]);
  fireEvent.click(await screen.findByRole('button', { name: 'Arkadaşa çiz' }));
  expect(screen.getByRole('dialog')).toHaveTextContent('Onlara bildirim gitmez');
  expect(screen.getByRole('button', { name: 'Çiz ve paylaş' })).toBeDisabled();
  fireEvent.focus(screen.getByRole('combobox'));
  fireEvent.click(await screen.findByRole('option', { name: /Ana Yılmaz/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Çiz ve paylaş' }));
  expect(await screen.findByText('Satır 1 kişiyle paylaşıldı.')).toBeInTheDocument();
  expect(create).toHaveBeenCalledTimes(1);
});

test('a selection across two paragraphs explains why it cannot be underlined', async () => {
  open([]);
  select(['p0', 2], ['p1', 25]);
  fireEvent.click(await screen.findByRole('button', { name: 'Arkadaşa çiz' }));
  expect(screen.getByRole('alert')).toHaveTextContent('tek bir paragrafın içinde olmalı');
  expect(screen.queryByRole('button', { name: 'Çiz ve paylaş' })).not.toBeInTheDocument();
});

test('a server refusal is shown and the form stays usable', async () => {
  const anchor = { paragraphIndex: 1, start: 5, end: 23, text: 'uzundu ve kimse uy', prefix: 'Gece ', suffix: 'umuyordu.' };
  open([search([ana]), { request: { query: CREATE_SHARED_HIGHLIGHT, variables: { chapterId: 'chapter', anchor, recipientIds: ['ana'] } }, error: new Error('Bir çizgiyi en fazla 10 kişiyle paylaşabilirsiniz.') }]);
  select(['p1', 5], ['p1', 23]);
  fireEvent.click(await screen.findByRole('button', { name: 'Arkadaşa çiz' }));
  fireEvent.focus(screen.getByRole('combobox'));
  fireEvent.click(await screen.findByRole('option', { name: /Ana Yılmaz/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Çiz ve paylaş' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('en fazla 10 kişiyle');
  expect(screen.getByRole('button', { name: 'Çiz ve paylaş' })).toBeEnabled();
});

const rights = entitlements => ({ request: { query: MY_ENTITLEMENTS }, maxUsageCount: 5, result: { data: { me: { id: 'me', entitlements } } } });
const openLine = async () => { select(['p1', 5], ['p1', 23]); fireEvent.click(await screen.findByRole('button', { name: 'Arkadaşa çiz' })); };
test('without the Reader package the package card takes the place of the form', async () => {
  open([search([]), rights([])]); await openLine();
  expect(await screen.findByRole('complementary', { name: 'Paket gerekiyor' })).toHaveTextContent('Arkadaşlarının seninle paylaştığı satırları paketin olmadan da görürsün.');
  expect(screen.queryByRole('button', { name: 'Çiz ve paylaş' })).not.toBeInTheDocument();
});
test('with the notebook a line can be kept for oneself; without it that is not offered', async () => {
  const anchor = { paragraphIndex: 1, start: 5, end: 23, text: 'uzundu ve kimse uy', prefix: 'Gece ', suffix: 'umuyordu.' };
  const { unmount } = open([search([]), rights(['READER_UNDERLINE', 'READER_QUOTE_NOTEBOOK']), { request: { query: CREATE_SHARED_HIGHLIGHT, variables: { chapterId: 'chapter', anchor, recipientIds: [] } }, result: { data: { createSharedHighlight: { id: 'l1', mine: true, recipients: [] } } } }]);
  await openLine(); fireEvent.click(screen.getByRole('button', { name: 'Yalnız kendime çiz' }));
  expect(await screen.findByText('Satırın altını kendin için çizdin.')).toBeInTheDocument(); unmount(); document.body.innerHTML = '';
  open([search([]), rights(['READER_UNDERLINE'])]); await openLine();
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Yalnız kendime çiz' })).not.toBeInTheDocument()); expect(screen.getByRole('button', { name: 'Çiz ve paylaş' })).toBeInTheDocument();
});

test('guests are only offered to save a quote', async () => {
  mockUser = null;
  open([]);
  select(['p1', 0], ['p1', 23]);
  expect(await screen.findByRole('dialog')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Arkadaşa çiz' })).not.toBeInTheDocument();
});

describe('muted senders in settings', () => {
  const mutedMock = people => ({ request: { query: GET_MUTED_HIGHLIGHT_SENDERS }, result: { data: { getMutedHighlightSenders: people } } });
  const view = (mocks, toast = jest.fn()) => render(<MockedProvider mocks={mocks} addTypename={false}><MemoryRouter><MutedSendersList showToast={toast} /></MemoryRouter></MockedProvider>);

  test('lists the people and brings their lines back', async () => {
    const toast = jest.fn();
    view([mutedMock([ana, { id: 'x', username: 'silinmiş-hesap', fullName: '', profilePicture: '' }]),
      { request: { query: UNMUTE_HIGHLIGHT_SENDER, variables: { userId: 'ana' } }, result: { data: { unmuteHighlightSender: { code: 200, message: 'ok' } } } },
      mutedMock([{ id: 'x', username: 'silinmiş-hesap', fullName: '', profilePicture: '' }])], toast);
    expect(await screen.findByRole('link', { name: 'Ana Yılmaz' })).toBeInTheDocument();
    expect(screen.getByText('Silinmiş hesap')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ana Yılmaz için çizgileri yeniden göster' }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Bu kişinin çizgileri yeniden görünecek.', 'success'));
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Ana Yılmaz' })).not.toBeInTheDocument());
  });

  test('says so when nobody is muted', async () => {
    view([mutedMock([])]);
    expect(await screen.findByText('Kimsenin çizgilerini gizlemedin.')).toBeInTheDocument();
  });
});
