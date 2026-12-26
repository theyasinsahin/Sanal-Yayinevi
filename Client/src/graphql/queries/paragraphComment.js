// src/graphql/queries/paragraphComment.js
import { gql } from '@apollo/client';

export const GET_PARAGRAPH_COMMENTS = gql`
  query GetParagraphComments($chapterId: ID!, $paragraphIndex: Int!) {
    getParagraphComments(chapterId: $chapterId, paragraphIndex: $paragraphIndex) {
      id content likedBy createdAt visibility isSpoiler underReview
      visibleTo { id username fullName }
      user { id username fullName profilePicture }
    }
  }
`;

export const GET_PARAGRAPH_COMMENT_COUNTS = gql`
  query GetParagraphCommentCounts($chapterId: ID!) {
    getParagraphCommentCounts(chapterId: $chapterId) {
      paragraphIndex
      count
    }
  }
`;
// Chapters of a book where the signed-in reader left paragraph comments (reader side panel).
export const GET_MY_COMMENTED_CHAPTERS = gql`
  query MyCommentedChapters($bookId: ID!) {
    myCommentedChapters(bookId: $bookId) {
      chapterId
      count
    }
  }
`;
