import { gql } from '@apollo/client';

export const GET_SHARED_HIGHLIGHTS = gql`
  query GetSharedHighlights($chapterId: ID!) {
    getSharedHighlights(chapterId: $chapterId) {
      id chapterId mine createdAt
      owner { id username fullName profilePicture }
      recipients { id username fullName profilePicture }
      anchor { paragraphIndex start end text prefix suffix chapterRevision }
    }
  }
`;
export const CREATE_SHARED_HIGHLIGHT = gql`
  mutation CreateSharedHighlight($chapterId: ID!, $anchor: HighlightAnchorInput!, $recipientIds: [ID!]!) {
    createSharedHighlight(chapterId: $chapterId, anchor: $anchor, recipientIds: $recipientIds) { id mine recipients { id username fullName profilePicture } }
  }
`;
export const DELETE_SHARED_HIGHLIGHT = gql`
  mutation DeleteSharedHighlight($id: ID!) { deleteSharedHighlight(id: $id) { code message } }
`;
export const HIDE_SHARED_HIGHLIGHT = gql`
  mutation HideSharedHighlight($id: ID!) { hideSharedHighlight(id: $id) { code message } }
`;
export const MUTE_HIGHLIGHT_SENDER = gql`
  mutation MuteHighlightSender($userId: ID!) { muteHighlightSender(userId: $userId) { code message } }
`;
export const UNMUTE_HIGHLIGHT_SENDER = gql`
  mutation UnmuteHighlightSender($userId: ID!) { unmuteHighlightSender(userId: $userId) { code message } }
`;
export const GET_MUTED_HIGHLIGHT_SENDERS = gql`
  query GetMutedHighlightSenders { getMutedHighlightSenders { id username fullName profilePicture } }
`;
