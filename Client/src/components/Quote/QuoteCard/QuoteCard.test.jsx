import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import QuoteCard from './index';
import { useQuery, useMutation } from '@apollo/client';
jest.mock('@apollo/client', () => ({ ...jest.requireActual('@apollo/client'), useMutation: jest.fn(), useQuery: jest.fn() }));
jest.mock('../../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../Messaging/ShareModal', () => () => null);
jest.mock('../../Sharing/SocialShareDialog', () => () => null);
jest.mock('@mui/icons-material', () => Object.fromEntries(['FlagOutlined', 'Favorite', 'FavoriteBorder', 'FormatQuote', 'Person', 'Repeat', 'ChatBubbleOutline', 'Delete', 'Send', 'IosShare'].map(name => [name, () => null])));
const quote = { id: 'quote', text: 'Özel alıntı metni', note: 'Saklı not', visibility: 'PRIVATE', user: { id: 'owner', username: 'owner' } };
beforeEach(() => { useQuery.mockReturnValue({}); useMutation.mockImplementation(() => [jest.fn().mockResolvedValue({ data: {} }), {}]); });

test.each([
  [999, '999', '1 B', '999', '1.000'],
  [999949, '999,9 B', '1 Mn', '999.949', '999.950'],
])('liking and unliking across %s preserves real integer arithmetic', (count, before, after, exactBefore, exactAfter) => {
  useAuth.mockReturnValue({ user: { id: 'reader' } });
  render(<MemoryRouter><QuoteCard quote={{ ...quote, visibility: 'PUBLIC', likedBy: new Array(count) }} /></MemoryRouter>);
  const like = screen.getByRole('button', { name: `${exactBefore} beğeni` });
  expect(like).toHaveTextContent(before);
  fireEvent.click(like);
  expect(screen.getByRole('button', { name: `${exactAfter} beğeni` })).toHaveTextContent(after);
  fireEvent.click(screen.getByRole('button', { name: `${exactAfter} beğeni` }));
  expect(screen.getByRole('button', { name: `${exactBefore} beğeni` })).toHaveTextContent(before);
});

test('a comment notification automatically expands the quote comments', () => {
  useAuth.mockReturnValue({ user: { id: 'reader' } });
  const comment = { id: 'target', content: 'Hello @reader', user: { id: 'owner', username: 'owner' } };
  useQuery.mockReturnValue({ data: { getQuoteComments: [comment] } });
  render(<MemoryRouter initialEntries={['/quotes/quote#quote-comment-target']}><QuoteCard quote={{ ...quote, visibility: 'PUBLIC' }} /></MemoryRouter>);
  expect(screen.getByRole('link', { name: '@reader' })).toHaveAttribute('href', '/yazar/reader');
  expect(screen.getByText(/Hello/)).toHaveAttribute('id', 'quote-comment-target');
});
test('only the owner can render a private quote and no social actions are offered', () => {
  useAuth.mockReturnValue({ user: { id: 'owner' } });
  const { rerender } = render(<MemoryRouter><QuoteCard quote={quote} /></MemoryRouter>);
  expect(screen.getByText('Özel · Sadece ben')).toBeInTheDocument();
  expect(screen.getByText(quote.text)).toBeInTheDocument();
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  useAuth.mockReturnValue({ user: { id: 'visitor' } });
  rerender(<MemoryRouter><QuoteCard quote={quote} /></MemoryRouter>);
  expect(screen.queryByText(quote.text)).not.toBeInTheDocument();
  expect(screen.queryByText(/Saklı not/)).not.toBeInTheDocument();
});

test('a revealed spoiler can be hidden again', () => {
  useAuth.mockReturnValue({ user: null });
  useQuery.mockReturnValue({ data: null });
  render(<MemoryRouter><QuoteCard quote={{ ...quote, visibility: 'PUBLIC', isSpoiler: true }} /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Sürprizbozan içeriyor, alıntıyı göster' }));
  expect(screen.queryByRole('button', { name: /alıntıyı göster/ })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Sürprizbozanı gizle' }));
  expect(screen.getByRole('button', { name: 'Sürprizbozan içeriyor, alıntıyı göster' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Sürprizbozanı gizle' })).not.toBeInTheDocument();
});

const publicQuote = { ...quote, visibility: 'PUBLIC', repostedBy: ['reader'], commentCount: 2, likedBy: [] };

test('undoing a repost asks first and only goes ahead after confirming', async () => {
  const mutations = [];
  useMutation.mockImplementation(() => { const fn = jest.fn().mockResolvedValue({ data: {} }); mutations.push(fn); return [fn, {}]; });
  useAuth.mockReturnValue({ user: { id: 'reader' } });
  render(<MemoryRouter><QuoteCard quote={publicQuote} /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: /yeniden paylaşım/ }));
  expect(screen.getByRole('alertdialog', { name: 'Yeniden paylaşımı geri al' })).toBeInTheDocument();
  expect(mutations.some(fn => fn.mock.calls.length)).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Vazgeç' }));
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: '1 yeniden paylaşım' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /yeniden paylaşım/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Evet, geri al' }));
  await screen.findByRole('button', { name: '0 yeniden paylaşım' });
  expect(mutations.some(fn => fn.mock.calls.some(([options]) => options?.variables?.originalQuoteId === 'quote'))).toBe(true);
});

test('the comment count on the button follows comments added here', async () => {
  useAuth.mockReturnValue({ user: { id: 'reader' } });
  useQuery.mockReturnValue({ data: { getQuoteComments: [] }, refetch: jest.fn() });
  render(<MemoryRouter><QuoteCard quote={publicQuote} /></MemoryRouter>);
  expect(screen.getByRole('button', { name: '2 yorum' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '2 yorum' }));
  fireEvent.change(screen.getByPlaceholderText('Yorum yaz...'), { target: { value: 'Güzel' } });
  fireEvent.click(screen.getByRole('button', { name: '' }));
  await screen.findByRole('button', { name: '3 yorum' });
});

test('deleting your own quote comment asks first and only deletes after confirming', async () => {
  const mutations = [];
  useMutation.mockImplementation(() => { const fn = jest.fn().mockResolvedValue({ data: {} }); mutations.push(fn); return [fn, {}]; });
  useAuth.mockReturnValue({ user: { id: 'reader' } });
  const mine = { id: 'mine', content: 'Benim yorumum', user: { id: 'reader', username: 'reader' } };
  useQuery.mockReturnValue({ data: { getQuoteComments: [mine] }, refetch: jest.fn() });
  render(<MemoryRouter><QuoteCard quote={publicQuote} /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: '2 yorum' }));
  fireEvent.click(screen.getByRole('button', { name: 'Yorumu sil' }));
  expect(screen.getByRole('alertdialog', { name: 'Yorumu sil' })).toBeInTheDocument();
  expect(mutations.some(fn => fn.mock.calls.some(([options]) => options?.variables?.id === 'mine'))).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Vazgeç' }));
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  expect(mutations.some(fn => fn.mock.calls.some(([options]) => options?.variables?.id === 'mine'))).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Yorumu sil' }));
  fireEvent.click(screen.getByRole('button', { name: 'Evet, sil' }));
  await screen.findByRole('button', { name: '1 yorum' });
  expect(mutations.some(fn => fn.mock.calls.some(([options]) => options?.variables?.id === 'mine'))).toBe(true);
});
