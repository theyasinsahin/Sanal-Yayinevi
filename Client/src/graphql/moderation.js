import { gql } from '@apollo/client';

export const REPORT_CONTENT = gql`
  mutation ReportContent($targetType: ModerationTarget!, $targetId: ID!, $reason: ReportReason!, $note: String) {
    reportContent(targetType: $targetType, targetId: $targetId, reason: $reason, note: $note) { alreadyReported }
  }
`;

const MODERATION_CASE_FIELDS = gql`
  fragment ModerationCaseFields on ModerationCase {
    id targetType targetId targetState place
    book { id title }
    author { id username fullName }
    source categories priority state resolution resolutionNote resolvedAt reportCount snapshot createdAt
    reviewer { id username fullName }
    assessment { rationale findings { category severity confidence spans } }
    reports { reason note reporter createdAt }
    appeal { text createdAt accepted note resolvedAt sameReviewer reviewer { id username fullName } }
  }
`;

export const MODERATION_QUEUE = gql`
  ${MODERATION_CASE_FIELDS}
  query ModerationQueue($view: ModerationView, $page: Int) {
    moderationQueue(view: $view, page: $page, limit: 20) {
      total page totalPages openCount appealedCount
      items { ...ModerationCaseFields }
    }
  }
`;

export const RESOLVE_MODERATION_CASE = gql`
  ${MODERATION_CASE_FIELDS}
  mutation ResolveModerationCase($id: ID!, $action: ModerationAction!, $note: String) {
    resolveModerationCase(id: $id, action: $action, note: $note) { ...ModerationCaseFields }
  }
`;

export const RESOLVE_MODERATION_APPEAL = gql`
  ${MODERATION_CASE_FIELDS}
  mutation ResolveModerationAppeal($id: ID!, $accept: Boolean!, $note: String!) {
    resolveModerationAppeal(id: $id, accept: $accept, note: $note) { ...ModerationCaseFields }
  }
`;

const MY_CASE_FIELDS = gql`
  fragment MyModerationCaseFields on MyModerationCase {
    id targetType state resolution resolutionNote resolvedAt snapshot canAppeal appealText appealAccepted appealNote createdAt
  }
`;

export const MY_MODERATION_CASES = gql`
  ${MY_CASE_FIELDS}
  query MyModerationCases($page: Int) {
    myModerationCases(page: $page, limit: 20) { total page totalPages items { ...MyModerationCaseFields } }
  }
`;

export const APPEAL_MODERATION = gql`
  ${MY_CASE_FIELDS}
  mutation AppealModeration($id: ID!, $text: String!) {
    appealModeration(id: $id, text: $text) { ...MyModerationCaseFields }
  }
`;

export const CHAPTER_WARNING_SUGGESTIONS = gql`
  query ChapterWarningSuggestions($bookId: ID!) {
    chapterWarningSuggestions(bookId: $bookId) { warning { id name } chapters { chapterId title reason } }
  }
`;

export const RESPOND_CHAPTER_WARNING_SUGGESTION = gql`
  mutation RespondChapterWarningSuggestion($bookId: ID!, $warningId: ID!, $accept: Boolean!) {
    respondChapterWarningSuggestion(bookId: $bookId, warningId: $warningId, accept: $accept) { id contentWarnings { id name } }
  }
`;
