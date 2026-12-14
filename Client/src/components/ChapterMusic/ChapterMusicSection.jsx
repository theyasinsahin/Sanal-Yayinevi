import React from 'react';
import { useQuery } from '@apollo/client';
import { CHAPTER_MUSIC_AVAILABLE } from '../../graphql/queries/chapter';
import ChapterMusicEditor from './ChapterMusicEditor';

/**
 * Shows the music editor only when the server says uploads can work. While the answer is loading, or if it
 * cannot be fetched, the editor stays hidden: a missing panel is better than one that fails on upload.
 * Music already attached to a chapter keeps playing for readers either way.
 */
export default function ChapterMusicSection(props) {
  const { data } = useQuery(CHAPTER_MUSIC_AVAILABLE, { fetchPolicy: 'cache-first' });
  if (!data?.chapterMusicAvailable) return null;
  return <ChapterMusicEditor {...props} />;
}
