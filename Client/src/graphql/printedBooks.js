import { WORK_CLASSIFICATION_FIELDS } from './classification';
import { gql } from '@apollo/client';

export const PRINTED_BOOK_FIELDS = gql`
  ${WORK_CLASSIFICATION_FIELDS}
  fragment PrintedBookFields on Book {
    ...WorkClassificationFields
    publicPath
    kind isbn printedAuthor publisher publicationYear publicationStatus purchaseUrl
    originalTitle translator preparedBy editionNumber coverDesigner pageDesigner printingPlace
    publicationEvidenceUrl reviewNote canEditContent
    submittedBy { id }
    myClaim { id status reviewNote }
    myEditRequest { id status reviewNote }
  }
`;
export const GET_PRINTED_BOOKS = gql`
  ${WORK_CLASSIFICATION_FIELDS}
  query GetPrintedBooks($page: Int, $search: String, $classification: ClassificationFilter, $pageSize: Int) {
    getPrintedBooks(page: $page, search: $search, classification: $classification, pageSize: $pageSize) {
      total page totalPages
      books { ...WorkClassificationFields publicPath id title printedAuthor publisher publicationYear isbn imageUrl pageCount description }
    }
  }
`;
export const LOOKUP_PRINTED_BOOK = gql`
  query LookupPrintedBook($isbn: String!) {
    lookupPrintedBook(isbn: $isbn) { isbn found title printedAuthor publisher publicationYear pageCount imageUrl }
  }
`;
export const GET_MY_PRINTED_SUBMISSIONS = gql`
  query GetMyPrintedSubmissions {
    getMyPrintedSubmissions { publicPath id title publicationStatus reviewNote }
  }
`;
export const SUBMIT_PRINTED_BOOK = gql`
  mutation SubmitPrintedBook($input: PrintedBookInput!) {
    submitPrintedBook(input: $input) { publicPath id title publicationStatus }
  }
`;
export const REQUEST_BOOK_CLAIM = gql`
  mutation RequestBookClaim($bookId: ID!, $evidence: String!, $evidenceUrl: String) {
    requestBookClaim(bookId: $bookId, evidence: $evidence, evidenceUrl: $evidenceUrl) { id status reviewNote }
  }
`;
export const GET_PRINTED_REVIEWS = gql`
  query GetPrintedReviews {
    getPrintedBookReviews {
      publicPath
      id title isbn printedAuthor publisher publicationYear pageCount description imageUrl
      purchaseUrl publicationEvidenceUrl submittedBy { id username fullName }
    }
    getBookClaimReviews {
      id evidence evidenceUrl status createdAt
      claimant { id username fullName }
      book { publicPath id title isbn printedAuthor }
    }
  }
`;
export const REVIEW_PRINTED_BOOK = gql`
  mutation ReviewPrintedBook($bookId: ID!, $approve: Boolean!, $note: String) {
    reviewPrintedBook(bookId: $bookId, approve: $approve, note: $note) { publicPath id publicationStatus reviewNote }
  }
`;
export const REVIEW_BOOK_CLAIM = gql`
  mutation ReviewBookClaim($claimId: ID!, $approve: Boolean!, $note: String) {
    reviewBookClaim(claimId: $claimId, approve: $approve, note: $note) { id status reviewNote }
  }
`;
export const CREATE_PRINTED_QUOTE = gql`
  mutation CreatePrintedQuote($bookId: ID!, $text: String!, $pageNumber: Int!, $note: String, $isSpoiler: Boolean, $visibility: QuoteVisibility = PUBLIC) {
    createQuote(bookId: $bookId, text: $text, pageNumber: $pageNumber, note: $note, isSpoiler: $isSpoiler, visibility: $visibility) { id text pageNumber visibility }
  }
`;
export const REQUEST_PRINTED_BOOK_EDIT = gql`
  mutation RequestPrintedBookEdit($bookId: ID!, $input: PrintedBookEditInput!, $reason: String!) {
    requestPrintedBookEdit(bookId: $bookId, input: $input, reason: $reason) { id status reviewNote }
  }
`;
export const GET_PRINTED_EDIT_REVIEWS = gql`
  query GetPrintedEditReviews {
    getPrintedBookEditReviews {
      id reason status createdAt
      changes { field before after }
      requester { id username fullName }
      book { id publicPath title isbn }
    }
  }
`;
export const REVIEW_PRINTED_BOOK_EDIT = gql`
  mutation ReviewPrintedBookEdit($requestId: ID!, $approve: Boolean!, $note: String) {
    reviewPrintedBookEdit(requestId: $requestId, approve: $approve, note: $note) { id status reviewNote }
  }
`;
