import { gql } from '@apollo/client';
import { PROFILE_BOOK_FIELDS } from './queries/user';

export const GET_READING_SHELF = gql`
  ${PROFILE_BOOK_FIELDS}
  query GetReadingShelf($userId: ID!, $shelf: ReadingShelf!, $page: Int) {
    getReadingShelf(userId: $userId, shelf: $shelf, page: $page) {
      total page totalPages canView
      items { source at book { ...ProfileBookFields } }
    }
  }
`;

export const GET_BOOK_READERS = gql`
  query GetBookReaders($bookId: ID!, $page: Int) {
    getBookReaders(bookId: $bookId, page: $page) {
      total finished page totalPages
      items { id hidden isCompleted completedChapterCount lastReadAt reader { id username fullName profilePicture } }
    }
  }
`;
