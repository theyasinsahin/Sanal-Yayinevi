import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import ChapterMusicSection from './ChapterMusicSection';
import { CHAPTER_MUSIC_AVAILABLE } from '../../graphql/queries/chapter';

jest.mock('./api', () => ({ validateMusicFile: jest.fn(), readMusicDuration: jest.fn(), changeChapterMusic: jest.fn() }));

const answer = value => [{ request: { query: CHAPTER_MUSIC_AVAILABLE }, result: { data: { chapterMusicAvailable: value } } }];
const settle = () => act(() => new Promise(resolve => setTimeout(resolve, 20)));
const show = mocks => render(<MockedProvider mocks={mocks} addTypename={false}><ChapterMusicSection chapterId="a" onChange={jest.fn()} /></MockedProvider>);

test('shows the editor when the server reports music as available', async () => {
  show(answer(true));
  expect(await screen.findByLabelText('Bölüm müziği düzenle')).toBeInTheDocument();
});

test('hides the editor when the server reports music as unavailable', async () => {
  show(answer(false));
  await settle();
  expect(screen.queryByLabelText('Bölüm müziği düzenle')).not.toBeInTheDocument();
});

test('keeps the editor hidden when the answer cannot be fetched', async () => {
  show([{ request: { query: CHAPTER_MUSIC_AVAILABLE }, error: new Error('offline') }]);
  await settle();
  expect(screen.queryByLabelText('Bölüm müziği düzenle')).not.toBeInTheDocument();
});
