import { gql } from '@apollo/client';

const MANUSCRIPT_REVIEW_FIELDS = gql`
  fragment ManuscriptReviewFields on ManuscriptReview {
    id bookId state failure canRetry source outdated estimatedUsd costUsd sharedWithPublishers createdAt finishedAt
    metrics { words chapters estimatedPages averageSentenceWords readability dialogueRatio lexicalDiversity }
    report { summary consistencyIssues { type chapterRefs note } strengths risks rubric { key score reason } comparableTitles { bookId title author reason } genreSuggestions { id name } audienceSuggestion { id name } contentWarningSuggestions { id name } }
    myEditorScore { scores { key score } note updatedAt }
  }
`;

export const MANUSCRIPT_REVIEW = gql`
  ${MANUSCRIPT_REVIEW_FIELDS}
  query ManuscriptReview($bookId: ID!) { manuscriptReview(bookId: $bookId) { ...ManuscriptReviewFields } }
`;
export const MANUSCRIPT_REVIEW_ESTIMATE = gql`
  query ManuscriptReviewEstimate($bookId: ID!) {
    manuscriptReviewEstimate(bookId: $bookId) { enabled source estimatedUsd limitUsd withinLimit alreadyReviewed metrics { words chapters estimatedPages averageSentenceWords readability dialogueRatio lexicalDiversity } consent { version text accepted acceptedAt } }
  }
`;
export const REQUEST_MANUSCRIPT_REVIEW = gql`
  ${MANUSCRIPT_REVIEW_FIELDS}
  mutation RequestManuscriptReview($bookId: ID!) { requestManuscriptReview(bookId: $bookId) { ...ManuscriptReviewFields } }
`;
export const SET_MANUSCRIPT_REVIEW_CONSENT = gql`
  mutation SetManuscriptReviewConsent($accept: Boolean!, $version: String) { setManuscriptReviewConsent(accept: $accept, version: $version) { version text accepted acceptedAt } }
`;
export const SET_MANUSCRIPT_REVIEW_SHARING = gql`
  ${MANUSCRIPT_REVIEW_FIELDS}
  mutation SetManuscriptReviewSharing($bookId: ID!, $shared: Boolean!) { setManuscriptReviewSharing(bookId: $bookId, shared: $shared) { ...ManuscriptReviewFields } }
`;
export const SAVE_MANUSCRIPT_EDITOR_SCORE = gql`
  mutation SaveManuscriptEditorScore($reviewId: ID!, $scores: [ManuscriptScoreInput!]!, $note: String) {
    saveManuscriptEditorScore(reviewId: $reviewId, scores: $scores, note: $note) { scores { key score } note updatedAt }
  }
`;
export const PUBLISHER_MANUSCRIPT_REVIEW = gql`
  query PublisherManuscriptReview($bookId: ID!) {
    publisherManuscriptReview(bookId: $bookId) { bookId title finishedAt metrics { words chapters estimatedPages averageSentenceWords readability dialogueRatio lexicalDiversity } summary consistencyIssues { type chapterRefs note } strengths risks rubric { key score reason } comparableTitles { bookId title author reason } genres audience contentWarnings }
  }
`;
