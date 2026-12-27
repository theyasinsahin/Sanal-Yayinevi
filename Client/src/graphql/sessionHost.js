import { gql } from '@apollo/client';

// The host package: rights, meetings, notes, numbers, co-hosts and the page of a room.
const MEETING = gql`
  fragment MeetingFields on SessionEvent {
    id title startsAt durationMinutes isCanceled reminded reminderCount
  }
`;
const NOTE = gql`
  fragment SessionNoteFields on SessionNote {
    id text publishedAt createdAt
    event { id title }
    author { id username fullName }
  }
`;

export const SESSION_ALLOWANCE = gql`
  query SessionAllowance { sessionAllowance { canOpen needsApproval closed unlimited types nextAt } }
`;
export const SESSION_EVENTS = gql`
  ${MEETING}
  query SessionEvents($sessionId: ID!, $accessCode: String) { sessionEvents(sessionId: $sessionId, accessCode: $accessCode) { ...MeetingFields } }
`;
export const UPCOMING_EVENTS = gql`
  ${MEETING}
  query UpcomingSessionEvents { upcomingSessionEvents(limit: 6) { ...MeetingFields session { id publicPath title type } } }
`;
export const SCHEDULE_EVENT = gql`
  ${MEETING}
  mutation ScheduleSessionEvent($sessionId: ID!, $input: SessionEventInput!) { scheduleSessionEvent(sessionId: $sessionId, input: $input) { ...MeetingFields } }
`;
export const CANCEL_EVENT = gql`
  ${MEETING}
  mutation CancelSessionEvent($id: ID!) { cancelSessionEvent(id: $id) { ...MeetingFields } }
`;
export const SET_REMINDER = gql`
  ${MEETING}
  mutation SetSessionEventReminder($id: ID!, $on: Boolean!, $accessCode: String) { setSessionEventReminder(id: $id, on: $on, accessCode: $accessCode) { ...MeetingFields } }
`;
export const SESSION_NOTES = gql`
  ${NOTE}
  query SessionNotes($sessionId: ID!, $accessCode: String) { sessionNotes(sessionId: $sessionId, accessCode: $accessCode) { ...SessionNoteFields } }
`;
export const SAVE_NOTE = gql`
  ${NOTE}
  mutation SaveSessionNote($sessionId: ID!, $input: SessionNoteInput!) { saveSessionNote(sessionId: $sessionId, input: $input) { ...SessionNoteFields } }
`;
export const DELETE_NOTE = gql`
  mutation DeleteSessionNote($id: ID!) { deleteSessionNote(id: $id) }
`;
export const SESSION_STATS = gql`
  query SessionStats($sessionId: ID!) {
    sessionStats(sessionId: $sessionId) {
      messages participants recentParticipants firstMessageAt lastMessageAt spanMinutes plannedMinutes
      events { messages participants event { id title startsAt reminderCount } }
    }
  }
`;
export const SESSION_ARCHIVE = gql`
  query SessionArchive($page: Int) {
    sessionArchive(page: $page) { total page totalPages items { closedAt messages noteCount eventCount session { id publicPath title } } }
  }
`;
export const UPDATE_PAGE = gql`
  mutation UpdateSessionPage($sessionId: ID!, $input: SessionPageInput!) { updateSessionPage(sessionId: $sessionId, input: $input) { id publicPath title description rules } }
`;
export const SET_COHOSTS = gql`
  mutation SetSessionCoHosts($sessionId: ID!, $usernames: [String!]!) {
    setSessionCoHosts(sessionId: $sessionId, usernames: $usernames) { id coHosts { id username fullName profilePicture } }
  }
`;
export const LEAVE_COHOSTS = gql`
  mutation LeaveSessionCoHosts($sessionId: ID!) { leaveSessionCoHosts(sessionId: $sessionId) }
`;
