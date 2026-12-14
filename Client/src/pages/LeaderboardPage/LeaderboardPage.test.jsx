import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import { MemoryRouter } from 'react-router-dom';
import LeaderboardPage from './index';
jest.mock('@mui/icons-material', () => require('../../../test-support/icons.cjs'));

let mockUser, mockEntries, mockRank;
const mockLiveQuery = jest.fn();
jest.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('../../components/Layout/MainLayout', () => ({ MainLayout: ({ children }) => <main>{children}</main> }));
jest.mock('../../hooks/useLiveScoreQuery', () => ({ useLiveScoreQuery: (...args) => mockLiveQuery(...args) }));
beforeEach(() => {
  mockUser = { id: 'reader' }; mockRank = { rank: 12, points: 30 };
  mockEntries = [{ rank: 1, points: 1500, user: { id: 'first', username: 'first', fullName: 'First Reader', profilePicture: '' } }];
  mockLiveQuery.mockReset().mockImplementation(query => ({ data: query.definitions.some(d => d.name?.value === 'GetUserRank') ? { getUserRank: mockRank } : { getLeaderboard: mockEntries }, loading: false }));
});
const show = () => render(<MockedProvider mocks={[]}><MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><LeaderboardPage /></MemoryRouter></MockedProvider>);

test('leaderboard profiles use public paths and a reader outside the leaders sees their own rank', () => {
  show();
  expect(screen.getAllByRole('link').every(link => link.getAttribute('href') === '/yazar/first')).toBe(true);
  expect(screen.getByText('Senin sıran')).toBeInTheDocument();
  expect(screen.getByText('#12')).toBeInTheDocument();
  expect(screen.getAllByText('1,5 B').length).toBeGreaterThan(0);
  expect(screen.getAllByTitle('1.500').length).toBeGreaterThan(0);
});
test('the page has a single h1 and the period buttons report which one is selected', () => {
  show();
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  expect(screen.getByRole('region', { name: "Betik'te kim ne yapmış" })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Genel' })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(screen.getByRole('button', { name: 'Aylık' }));
  expect(screen.getByRole('button', { name: 'Aylık' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('button', { name: 'Genel' })).toHaveAttribute('aria-pressed', 'false');
});
test('the top three get a podium ordered second, first, third', () => {
  mockEntries = ['bir', 'iki', 'uc'].map((name, index) => ({ rank: index + 1, points: 300 - index * 100, user: { id: name, username: name, fullName: name, profilePicture: '' } }));
  show();
  const podium = within(screen.getByRole('list', { name: 'İlk üç' })).getAllByRole('listitem');
  expect(podium.map(item => item.textContent.match(/\d\. sıra/)[0])).toEqual(['2. sıra', '1. sıra', '3. sıra']);
});
test('period tabs request the selected period for both rankings', () => {
  show(); fireEvent.click(screen.getByRole('button', { name: 'Haftalık' }));
  expect(mockLiveQuery.mock.calls.some(([, options]) => options.variables?.period === 'weekly')).toBe(true);
});
test('the reader own rank is not duplicated when they already appear in the leaderboard', () => {
  // The list starts at fourth place, so the reader stands there.
  mockEntries = ['bir', 'iki', 'uc', 'reader'].map((name, index) => ({ rank: index + 1, points: 400 - index * 100, user: { id: name, username: name, fullName: name, profilePicture: '' } }));
  show();
  expect(screen.queryByText('Senin sıran')).not.toBeInTheDocument();
  // Inspect structural markup that has no independent accessible control.
  // eslint-disable-next-line testing-library/no-node-access
  expect(document.querySelector('.leaderboard-row.is-me')).toBeInTheDocument();
});
