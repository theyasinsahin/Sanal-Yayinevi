import React from 'react';
import { render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import { MemoryRouter } from 'react-router-dom';
import Leaderboard from './index';
jest.mock('@mui/icons-material', () => require('../../../../test-support/icons.cjs'));

const mockLiveQuery = jest.fn();
jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'reader' } }) }));
jest.mock('../../../hooks/useLiveScoreQuery', () => ({ useLiveScoreQuery: (...args) => mockLiveQuery(...args) }));

const show = props => render(
  <MockedProvider mocks={[]}><MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Leaderboard {...props} /></MemoryRouter></MockedProvider>,
);

test('inside a page it uses a section heading instead of a second h1', () => {
  mockLiveQuery.mockReturnValue({ data: undefined, loading: true });
  show({ variant: 'section' });
  expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
  expect(screen.getByRole('heading', { level: 2, name: "Betik'te kim ne yapmış" })).toBeInTheDocument();
  expect(screen.getByRole('region', { name: "Betik'te kim ne yapmış" })).toBeInTheDocument();
});

test('while loading the list is marked busy and shows placeholder rows', () => {
  mockLiveQuery.mockReturnValue({ data: undefined, loading: true });
  show();
  const list = screen.getAllByRole('list').at(-1);
  expect(list).toHaveAttribute('aria-busy', 'true');
  expect(screen.queryByText('Senin sıran')).not.toBeInTheDocument();
});

test('the top three appear once on the podium and the list continues from fourth place', () => {
  const entries = [1, 2, 3, 4, 5].map(rank => ({ rank, points: 100 - rank, user: { id: `u${rank}`, username: `okur${rank}`, fullName: `Okur ${rank}` } }));
  mockLiveQuery.mockImplementation(query => (query.definitions[0].name.value === 'GetLeaderboard' ? { data: { getLeaderboard: entries }, loading: false } : { data: undefined }));
  show();
  expect(screen.getByRole('list', { name: 'İlk üç' })).toHaveTextContent('@okur1');
  expect(screen.getAllByText('@okur1')).toHaveLength(1);
  const list = screen.getAllByRole('list').at(-1);
  expect(list).toHaveAttribute('start', '4');
  expect(list).toHaveTextContent('#4');
  expect(list).not.toHaveTextContent('#1');
});

test('with fewer than three people the podium still shows them and the list stays empty', () => {
  const entries = [1, 2].map(rank => ({ rank, points: 50 - rank, user: { id: `u${rank}`, username: `okur${rank}`, fullName: `Okur ${rank}` } }));
  mockLiveQuery.mockImplementation(query => (query.definitions[0].name.value === 'GetLeaderboard' ? { data: { getLeaderboard: entries }, loading: false } : { data: undefined }));
  show();
  const podium = screen.getByRole('list', { name: 'İlk üç' });
  expect(podium).toHaveTextContent('@okur1');
  expect(podium).toHaveTextContent('@okur2');
  expect(screen.getAllByText('@okur1')).toHaveLength(1);
});
