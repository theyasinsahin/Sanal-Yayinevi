import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import { MemoryRouter } from 'react-router-dom';
import ParagraphCommentPanel from './index';
import { GET_PARAGRAPH_COMMENTS } from '../../../graphql/queries/paragraphComment';
import { ADD_PARAGRAPH_COMMENT, DELETE_PARAGRAPH_COMMENT } from '../../../graphql/mutations/paragraphComment';
import { SEARCH_FOLLOWED_PEOPLE } from '../../../graphql/userBlock';
import RegistrationPrompt from '../../Registration/RegistrationPrompt';
import { finishRegistrationIntent, saveRegistrationIntent } from '../../../utils/registrationIntent';
jest.mock('@mui/icons-material', () => require('../../../../test-support/icons.cjs'));

let mockUser;
jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));
beforeEach(() => { mockUser = { id: 'reader' }; sessionStorage.clear(); });
const comment = { __typename: 'ParagraphComment', id: 'comment', content: 'A thought', likedBy: [], createdAt: String(Date.now()), visibility: 'PUBLIC', isSpoiler: false, underReview: false, visibleTo: [], user: { __typename: 'User', id: 'reader', username: 'reader', fullName: 'Reader', profilePicture: '' } };
const variables = { chapterId: 'chapter', paragraphIndex: 3 };
const list = comments => ({ request: { query: GET_PARAGRAPH_COMMENTS, variables }, result: { data: { getParagraphComments: comments } } });
const show = (mocks, onCommentAdded) => render(<MockedProvider mocks={mocks}><MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><RegistrationPrompt /><ParagraphCommentPanel bookId="book" {...variables} onClose={jest.fn()} onCommentAdded={onCommentAdded} /></MemoryRouter></MockedProvider>);

test('guests can read and draft a paragraph comment, but posting requests registration', async () => {
  mockUser = null; show([list([comment])]);
  expect(await screen.findByText('A thought')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: '@reader' })).toHaveAttribute('href', '/yazar/reader');
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'My draft' } });
  fireEvent.click(screen.getByRole('button', { name: 'Gönder' }));
  expect(screen.getByRole('dialog', { name: 'Sohbete katıl' })).toBeInTheDocument();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.getByRole('textbox')).toHaveValue('My draft');
  expect(screen.queryByRole('button', { name: 'Yorumu sil' })).not.toBeInTheDocument();
});

test('a restored paragraph draft is not automatically posted after authentication', async () => {
  saveRegistrationIntent({ action: 'paragraph-comment', returnTo: '/book-reader/book', bookId: 'book', ...variables, draft: 'Keep my draft' });
  finishRegistrationIntent({ userId: 'reader' });
  show([list([])]);
  expect(await screen.findByRole('textbox')).toHaveValue('Keep my draft');
  expect(screen.getByRole('button', { name: 'Gönder' })).toBeEnabled();
});
test('posting trims content, sends the selected paragraph and refreshes its comment list', async () => {
  const add = jest.fn(() => ({ data: { addParagraphComment: comment } }));
  show([list([]), { request: { query: ADD_PARAGRAPH_COMMENT, variables: { bookId: 'book', ...variables, content: 'A thought' } }, result: add }, list([comment])]);
  expect(await screen.findByText('Henüz yorum yok. İlk yorumu sen yap!')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Gönder' })).toBeDisabled();
  fireEvent.change(screen.getByPlaceholderText('Yorumunuzu yazın...'), { target: { value: ' A thought ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Gönder' }));
  await waitFor(() => expect(add).toHaveBeenCalledTimes(1));
  expect(await screen.findByRole('link', { name: '@reader' })).toBeInTheDocument();
  expect(screen.getByPlaceholderText('Yorumunuzu yazın...')).toHaveValue('');
});
test('the author can delete their own paragraph comment and refresh the list', async () => {
  const remove = jest.fn(() => ({ data: { deleteParagraphComment: { __typename: 'Status', code: 200, message: 'Deleted' } } }));
  show([list([comment]), { request: { query: DELETE_PARAGRAPH_COMMENT, variables: { id: 'comment' } }, result: remove }, list([])]);
  expect(await screen.findByText('A thought')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Yorumu sil' }));
  await waitFor(() => expect(screen.queryByText('A thought')).not.toBeInTheDocument());
  expect(remove).toHaveBeenCalledTimes(1);
});

const person = { __typename: 'PickablePerson', id: 'ana', username: 'ana', fullName: 'Ana Yılmaz', profilePicture: '' };
const people = { request: { query: SEARCH_FOLLOWED_PEOPLE, variables: { search: '', limit: 10 } }, result: { data: { searchFollowedPeople: [person] } } };
const mine = extra => ({ ...comment, ...extra });
const write = text => fireEvent.change(screen.getByPlaceholderText('Yorumunuzu yazın...'), { target: { value: text } });

test('a private comment is sent with the people chosen and tells the author who sees it', async () => {
  const added = jest.fn();
  const saved = mine({ visibility: 'PRIVATE', visibleTo: [{ __typename: 'PickablePerson', id: 'ana', username: 'ana', fullName: 'Ana Yılmaz' }] });
  const add = jest.fn(() => ({ data: { addParagraphComment: saved } }));
  show([list([]), people, people, { request: { query: ADD_PARAGRAPH_COMMENT, variables: { bookId: 'book', ...variables, content: 'Sır', visibility: 'PRIVATE', recipientIds: ['ana'] } }, result: add }, list([saved])], added);
  expect(await screen.findByText('Henüz yorum yok. İlk yorumu sen yap!')).toBeInTheDocument();
  expect(screen.getByRole('radio', { name: 'Herkes' })).toBeChecked();
  fireEvent.click(screen.getByRole('radio', { name: 'Özel (ben ve seçtiklerim)' }));
  expect(screen.getByText('Kimseyi seçmezsen yorumu yalnız sen görürsün.')).toBeInTheDocument();
  fireEvent.focus(screen.getByRole('combobox'));
  fireEvent.click(await screen.findByRole('option', { name: /Ana Yılmaz/ }));
  write('Sır');
  fireEvent.click(screen.getByRole('button', { name: 'Gönder' }));
  await waitFor(() => expect(add).toHaveBeenCalledTimes(1));
  expect(await screen.findByText(/Görenler: Ana Yılmaz\./)).toBeInTheDocument();
  expect(added).toHaveBeenCalled();
  // the private choice stays for the next comment
  expect(screen.getByRole('radio', { name: 'Özel (ben ve seçtiklerim)' })).toBeChecked();
});

test('a private comment with nobody chosen is only for the author', async () => {
  const saved = mine({ visibility: 'PRIVATE' });
  show([list([saved])]);
  expect(await screen.findByText('Yalnız sen görüyorsun.', { exact: false })).toBeInTheDocument();
});

test('a person it was shared with sees that it was shared with them', async () => {
  mockUser = { id: 'ana' };
  show([list([mine({ visibility: 'PRIVATE', visibleTo: [] })])]);
  expect(await screen.findByText('Seninle paylaşıldı.', { exact: false })).toBeInTheDocument();
});

test('a spoiler stays hidden until asked, can be hidden again, and has no tag beside it', async () => {
  mockUser = { id: 'ana' };
  show([list([mine({ isSpoiler: true, content: 'Katil uşak' })])]);
  expect(await screen.findByRole('button', { name: 'Sürprizbozan içerik. Göstermek için tıkla.' })).toBeInTheDocument();
  expect(screen.queryByText('Katil uşak')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Sürprizbozan içerik. Göstermek için tıkla.' }));
  expect(screen.getByText('Katil uşak')).toBeInTheDocument();
  expect(screen.queryByText('Sürprizbozan', { selector: '.pcpanel-tag' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Sürprizbozanı gizle' }));
  expect(screen.queryByText('Katil uşak')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Sürprizbozan içerik. Göstermek için tıkla.' })).toBeInTheDocument();
});

test('ticking "Yorumum sürprizbozan içeriyor" marks a new comment, and the author\'s own spoiler starts hidden too', async () => {
  const saved = mine({ isSpoiler: true });
  const add = jest.fn(() => ({ data: { addParagraphComment: saved } }));
  show([list([saved]), { request: { query: ADD_PARAGRAPH_COMMENT, variables: { bookId: 'book', ...variables, content: 'Uyarı', isSpoiler: true } }, result: add }, list([saved])]);
  expect(await screen.findByRole('button', { name: 'Sürprizbozan içerik. Göstermek için tıkla.' })).toBeInTheDocument();
  write('Uyarı');
  fireEvent.click(screen.getByRole('checkbox', { name: 'Yorumum sürprizbozan içeriyor' }));
  fireEvent.click(screen.getByRole('button', { name: 'Gönder' }));
  await waitFor(() => expect(add).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Yorumum sürprizbozan içeriyor' })).not.toBeChecked());
});

test('a refused private comment keeps the draft and shows why', async () => {
  show([list([]), people, { request: { query: ADD_PARAGRAPH_COMMENT, variables: { bookId: 'book', ...variables, content: 'Sır', visibility: 'PRIVATE', recipientIds: [] } }, error: new Error('Yalnızca takip ettiğiniz ve seçilebilir kişileri ekleyebilirsiniz.') }]);
  fireEvent.click(await screen.findByRole('radio', { name: 'Özel (ben ve seçtiklerim)' }));
  write('Sır');
  fireEvent.click(screen.getByRole('button', { name: 'Gönder' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Yalnızca takip ettiğiniz');
  expect(screen.getByPlaceholderText('Yorumunuzu yazın...')).toHaveValue('Sır');
});

test('guests are not offered visibility or spoiler choices', async () => {
  mockUser = null;
  show([list([])]);
  expect(await screen.findByRole('textbox')).toBeInTheDocument();
  expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  expect(screen.queryByRole('checkbox', { name: 'Yorumum sürprizbozan içeriyor' })).not.toBeInTheDocument();
});
