import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import CommentList from './index';

jest.mock('../CommentItem', () => ({ comment }) => <p data-testid="comment">{comment.content}</p>);

const minutesAgo = minutes => new Date(Date.now() - minutes * 60000).toISOString();
const make = (id, minutes, likes = 0, extra = {}) => ({ id, content: id, date: minutesAgo(minutes), likedBy: new Array(likes).fill('u'), parentId: null, ...extra });
const shown = () => screen.getAllByTestId('comment').map(node => node.textContent);

test('fresh comments first, then the most liked; a reply stays with its parent and is not listed on its own', () => {
  render(<CommentList currentUserId="me" bookId="b" comments={[make('old-liked', 900, 4), make('fresh', 2), make('old-plain', 500), make('reply', 1, 0, { parentId: 'old-liked' })]} />);
  expect(shown()).toEqual(['fresh', 'old-liked', 'old-plain']);
});

test('only five comments show at first and "Devamını gör" adds five more each time', () => {
  const comments = Array.from({ length: 13 }, (_, index) => make(`c${index}`, 100 + index, 13 - index));
  render(<CommentList currentUserId="me" bookId="b" comments={comments} />);
  expect(shown()).toHaveLength(5);
  fireEvent.click(screen.getByRole('button', { name: 'Devamını gör (+5)' }));
  expect(shown()).toHaveLength(10);
  fireEvent.click(screen.getByRole('button', { name: 'Devamını gör (+3)' }));
  expect(shown()).toHaveLength(13);
  expect(screen.queryByRole('button', { name: /Devamını gör/ })).not.toBeInTheDocument();
});

test('five or fewer comments show no "Devamını gör"', () => {
  render(<CommentList currentUserId="me" bookId="b" comments={[make('a', 30), make('b', 40)]} />);
  expect(screen.queryByRole('button', { name: /Devamını gör/ })).not.toBeInTheDocument();
});
