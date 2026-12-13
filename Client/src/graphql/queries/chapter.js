import { gql } from '@apollo/client';

export const GET_CHAPTER_BY_ID = gql`
    query GetChapterById($id:ID!){
        getChapterById(id:$id){
            id,
            title,
            content,
            canReadContent accessStatus isHidden
            createdAt,
        }
    }
`;

export const CHAPTER_MUSIC_AVAILABLE = gql`
  query ChapterMusicAvailable { chapterMusicAvailable }
`;
