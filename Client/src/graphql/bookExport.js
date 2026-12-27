import { gql } from '@apollo/client';

const EXPORT_FIELDS = gql`
  fragment BookExportFields on BookExport {
    id format state failure includeHidden sizeBytes pages omittedPictures missingCharacters createdAt expiresAt
  }
`;

export const BOOK_EXPORTS = gql`
  ${EXPORT_FIELDS}
  query BookExports($bookId: ID!) {
    bookExports(bookId: $bookId) { ...BookExportFields }
  }
`;

export const REQUEST_BOOK_EXPORT = gql`
  ${EXPORT_FIELDS}
  mutation RequestBookExport($bookId: ID!, $format: BookExportFormat!, $includeHidden: Boolean) {
    requestBookExport(bookId: $bookId, format: $format, includeHidden: $includeHidden) { ...BookExportFields }
  }
`;
