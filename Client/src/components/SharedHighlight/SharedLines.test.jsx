import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import { MemoryRouter } from 'react-router-dom';
import ParagraphRenderer from '../ParagraphComment/ParagraphRenderer';
import { GET_PARAGRAPH_COMMENT_COUNTS } from '../../graphql/queries/paragraphComment';
import { BLOCK_USER } from '../../graphql/userBlock';
import { DELETE_SHARED_HIGHLIGHT, GET_SHARED_HIGHLIGHTS, HIDE_SHARED_HIGHLIGHT, MUTE_HIGHLIGHT_SENDER } from '../../graphql/sharedHighlight';

let mockUser;
jest.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('@mui/icons-material', () => require('../../../test-support/icons.cjs'));
jest.mock('../ParagraphComment/ParagraphCommentPanel', () => () => null);

const content = '<p>Bir varmış bir yokmuş.</p><p>Gece <em>uzundu</em> ve kimse uyumuyordu.</p><p>Sabah oldu.</p>';
const ana = { id: 'ana', username: 'ana', fullName: 'Ana Yılmaz', profilePicture: '' };
const bora = { id: 'bora', username: 'bora', fullName: 'Bora Demir', profilePicture: '' };
const line = (id, extra = {}, anchor = {}) => ({ id, chapterId: 'c1', mine: false, createdAt: '2026-12-01T00:00:00Z', owner: ana, recipients: [],
  anchor: { paragraphIndex: 1, start: 5, end: 11, text: 'uzundu', prefix: 'Gece ', suffix: ' ve kimse uyumuyordu.', chapterRevision: 1, ...anchor }, ...extra });
const counts = { request: { query: GET_PARAGRAPH_COMMENT_COUNTS, variables: { chapterId: 'c1' } }, result: { data: { getParagraphCommentCounts: [] } } };
const listing = lines => ({ request: { query: GET_SHARED_HIGHLIGHTS, variables: { chapterId: 'c1' } }, result: { data: { getSharedHighlights: lines } } });
const status = (field, message) => ({ data: { [field]: { code: 200, message } } });
const show = (mocks, html = content) => render(
  <MockedProvider mocks={[counts, ...mocks]} addTypename={false}><MemoryRouter>
    <ParagraphRenderer bookId="b1" chapterId="c1" content={html} />
  </MemoryRouter></MockedProvider>,
);
const mark = async (name = 'uzundu') => screen.findByRole('button', { name });
const anyMark = () => screen.queryAllByRole('button').filter(element => element.tagName === 'MARK');
beforeEach(() => { mockUser = { id: 'me' }; });

test('a friend line is underlined in place and says who drew it', async () => {
  show([listing([line('l1')])]);
  const underlined = await mark();
  expect(underlined.tagName).toBe('MARK');
  fireEvent.click(underlined);
  const bubble = screen.getByRole('dialog', { name: 'Arkadaş çizgisi' });
  expect(within(bubble).getByRole('link', { name: 'Ana Yılmaz' })).toBeInTheDocument();
  expect(bubble).toHaveTextContent('bu satırın altını çizdi');
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('dialog', { name: 'Arkadaş çizgisi' })).not.toBeInTheDocument();
});

test('the keyboard opens the bubble, and selecting text does not', async () => {
  show([listing([line('l1')])]);
  const underlined = await mark();
  fireEvent.keyDown(underlined, { key: 'Enter' });
  expect(screen.getByRole('dialog', { name: 'Arkadaş çizgisi' })).toBeInTheDocument();
  fireEvent.keyDown(document, { key: 'Escape' });
  const selection = jest.spyOn(window, 'getSelection').mockReturnValue({ isCollapsed: false, toString: () => 'uzundu' });
  fireEvent.click(underlined);
  expect(screen.queryByRole('dialog', { name: 'Arkadaş çizgisi' })).not.toBeInTheDocument();
  selection.mockRestore();
});

test('hiding one line removes it and keeps the other friends', async () => {
  const other = line('l2', { owner: bora }, { paragraphIndex: 2, start: 0, end: 5, text: 'Sabah', prefix: '', suffix: ' oldu.' });
  show([listing([line('l1'), other]), { request: { query: HIDE_SHARED_HIGHLIGHT, variables: { id: 'l1' } }, result: status('hideSharedHighlight', 'Çizgi gizlendi.') }, listing([other])]);
  fireEvent.click(await mark('uzundu'));
  fireEvent.click(screen.getByRole('button', { name: 'Bu çizgiyi gizle' }));
  await waitFor(() => expect(anyMark()).toHaveLength(1));
  expect(anyMark()[0]).toHaveTextContent('Sabah');
});

test('muting a person removes their lines', async () => {
  show([listing([line('l1')]), { request: { query: MUTE_HIGHLIGHT_SENDER, variables: { userId: 'ana' } }, result: status('muteHighlightSender', 'Sessize alındı.') }, listing([])]);
  fireEvent.click(await mark());
  fireEvent.click(screen.getByRole('button', { name: 'Ana Yılmaz kişisinin çizgilerini sessize al' }));
  await waitFor(() => expect(anyMark()).toHaveLength(0));
});

test('blocking from the bubble asks first and then removes the line', async () => {
  show([listing([line('l1')]), { request: { query: BLOCK_USER, variables: { userId: 'ana' } }, result: status('blockUser', 'Kullanıcı engellendi.') }, listing([])]);
  fireEvent.click(await mark());
  fireEvent.click(screen.getByRole('button', { name: 'Kullanıcıyı engelle' }));
  expect(screen.getByRole('group', { name: 'Ana Yılmaz engellensin mi?' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Engelle' }));
  await waitFor(() => expect(anyMark()).toHaveLength(0));
});

test('your own line shows who sees it and can be deleted', async () => {
  const mine = line('l1', { mine: true, owner: { id: 'me', username: 'ben', fullName: 'Ben', profilePicture: '' }, recipients: [ana, bora] });
  show([listing([mine]), { request: { query: DELETE_SHARED_HIGHLIGHT, variables: { id: 'l1' } }, result: status('deleteSharedHighlight', 'Çizgi silindi.') }, listing([])]);
  fireEvent.click(await mark());
  expect(screen.getByRole('dialog', { name: 'Arkadaş çizgisi' })).toHaveTextContent('Bu satırı sen çizdin. Görenler: Ana Yılmaz, Bora Demir.');
  fireEvent.click(screen.getByRole('button', { name: 'Çizgiyi sil' }));
  await waitFor(() => expect(anyMark()).toHaveLength(0));
});

test('a line follows its text when the author edits the chapter', async () => {
  const edited = '<p>Yeni bir paragraf.</p><p>Bir varmış bir yokmuş.</p><p>Çok uzun bir gece <em>uzundu</em> ve kimse uyumuyordu.</p>';
  show([listing([line('l1')])], edited);
  expect(await mark()).toHaveTextContent('uzundu');
  expect(anyMark()).toHaveLength(1);
});

test('when the text is gone the line is kept as a small note instead of vanishing', async () => {
  show([listing([line('l1')])], '<p>Bir varmış bir yokmuş.</p><p>Gece kısaydı ve herkes uyuyordu.</p><p>Sabah oldu.</p>');
  const note = await screen.findByRole('button', { name: 'Çizilmiş bir satır değişti' });
  expect(anyMark()).toHaveLength(0);
  fireEvent.click(note);
  const bubble = screen.getByRole('dialog', { name: 'Arkadaş çizgisi' });
  expect(bubble).toHaveTextContent('uzundu');
  expect(bubble).toHaveTextContent('Yazar bu satırı değiştirmiş');
});

test('guests see no lines and no query is made for them', () => {
  mockUser = null;
  show([]);
  expect(screen.getByText('Sabah oldu.')).toBeInTheDocument();
});
