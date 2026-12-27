import { gql } from '@apollo/client';
import { WORK_CLASSIFICATION_FIELDS } from './classification';

// The tools of the Reader package: notebook, weekly report, goals, personal recommendations and the look of the reader.
const NOTEBOOK_ENTRY_FIELDS = gql`
  fragment NotebookEntryFields on NotebookEntry { id source sourceId text note bookId bookTitle authorName chapterId chapterTitle collectionIds collectedAt }
`;
export const NOTEBOOK = gql`
  ${NOTEBOOK_ENTRY_FIELDS}
  query Notebook($search: String, $collectionId: ID, $source: NotebookSource, $page: Int) {
    notebook(search: $search, collectionId: $collectionId, source: $source, page: $page) { total page pages size writable items { ...NotebookEntryFields } }
    notebookCollections { id name count }
  }
`;
export const SAVE_NOTEBOOK_ENTRY = gql`
  ${NOTEBOOK_ENTRY_FIELDS}
  mutation SaveNotebookEntry($source: NotebookSource!, $sourceId: ID!, $note: String, $collectionIds: [ID!]) {
    saveNotebookEntry(source: $source, sourceId: $sourceId, note: $note, collectionIds: $collectionIds) { ...NotebookEntryFields }
  }
`;
export const REMOVE_NOTEBOOK_ENTRY = gql`
  mutation RemoveNotebookEntry($id: ID!) { removeNotebookEntry(id: $id) { code message } }
`;
export const SAVE_NOTEBOOK_COLLECTION = gql`
  mutation SaveNotebookCollection($id: ID, $name: String!) { saveNotebookCollection(id: $id, name: $name) { id name count } }
`;
export const DELETE_NOTEBOOK_COLLECTION = gql`
  mutation DeleteNotebookCollection($id: ID!) { deleteNotebookCollection(id: $id) { code message } }
`;

export const WEEKLY_REPORT = gql`
  query WeeklyReportPage($week: String) {
    weeklyReportWeeks
    weeklyReport(week: $week) {
      week minutes books chapters activeDays streak points hasActivity imageUrl
      genres { name minutes }
      topBooks { bookId title minutes }
      badges { name icon }
      near { name icon remaining unit }
      topLine { text bookId bookTitle people }
      previous { minutes chapters activeDays points }
    }
  }
`;

const READING_GOAL_FIELDS = gql`
  fragment ReadingGoalFields on ReadingGoal { id period kind target value periodEndsAt endsAt measurable past { startsAt value reached } }
`;
export const READING_GOALS = gql`
  ${READING_GOAL_FIELDS}
  query ReadingGoals { readingGoals { ...ReadingGoalFields } }
`;
export const SET_READING_GOAL = gql`
  ${READING_GOAL_FIELDS}
  mutation SetReadingGoal($period: ReadingGoalPeriod!, $kind: ReadingGoalKind!, $target: Int!, $days: Int) {
    setReadingGoal(period: $period, kind: $kind, target: $target, days: $days) { ...ReadingGoalFields }
  }
`;
export const REMOVE_READING_GOAL = gql`
  mutation RemoveReadingGoal($id: ID!) { removeReadingGoal(id: $id) { code message } }
`;

export const YEAR_IN_REVIEW = gql`
  query YearInReviewPage($year: Int) {
    yearInReviewYears
    yearInReview(year: $year) {
      year through final hasActivity minutes books chapters finishedBooks activeDays longestStreak points imageUrl authorImageUrl
      genres { name minutes } topBooks { bookId title minutes } badges { name icon } topLine { text bookId bookTitle people }
      quotes { text bookId bookTitle likes } author { chapters readers finished }
    }
  }
`;

/** What the reader's own profile offers: rights and switches in one question. */
export const READER_TOOLS = gql`
  query ReaderTools { appFeatures { subscriptions weeklyReport aiRecommendations yearInReview } me { id entitlements } }
`;
export const READER_SETTINGS = gql`
  query ReaderSettings { appFeatures { subscriptions weeklyReport aiRecommendations } me { id entitlements personalRecommendations notificationSettings { emailWeeklyReport } } }
`;
export const SAVE_WEEKLY_REPORT_EMAIL = gql`
  mutation SaveWeeklyReportEmail($settings: NotificationSettingsInput!) { updateNotificationSettings(notificationSettings: $settings) { id notificationSettings { emailWeeklyReport } } }
`;
export const SET_PERSONAL_RECOMMENDATIONS = gql`
  mutation SetPersonalRecommendations($enabled: Boolean!) { setPersonalRecommendations(enabled: $enabled) { id personalRecommendations } }
`;
export const PERSONAL_RECOMMENDATIONS = gql`
  ${WORK_CLASSIFICATION_FIELDS}
  query PersonalRecommendations($limit: Int) {
    personalRecommendations(limit: $limit) {
      state
      items { reason kind book { publicPath id title description imageUrl status publishDate stats { likes views } ...WorkClassificationFields author { id username fullName profilePicture } } }
    }
  }
`;

export const READER_APPEARANCE = gql`
  query ReaderAppearance { me { id entitlements readerAppearance { background font spacing width } } }
`;
export const UPDATE_READER_APPEARANCE = gql`
  mutation UpdateReaderAppearance($appearance: ReaderAppearanceInput!) { updateReaderAppearance(appearance: $appearance) { id readerAppearance { background font spacing width } } }
`;
