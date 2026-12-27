import { gql } from '@apollo/client';

const ROADMAP_FIELDS = gql`
  fragment RoadmapFields on RoadmapItem { id title description status votes voted }
`;
export const ROADMAP = gql`
  ${ROADMAP_FIELDS}
  query RoadmapPage { roadmap { canVote items { ...RoadmapFields } } earlyAccess { feature name description } }
`;
export const VOTE_ROADMAP_ITEM = gql`
  ${ROADMAP_FIELDS}
  mutation VoteRoadmapItem($id: ID!, $voted: Boolean!) { voteRoadmapItem(id: $id, voted: $voted) { ...RoadmapFields } }
`;
export const ADMIN_ROADMAP = gql`
  ${ROADMAP_FIELDS}
  query AdminRoadmap { adminRoadmap { ...RoadmapFields } }
`;
export const SAVE_ROADMAP_ITEM = gql`
  ${ROADMAP_FIELDS}
  mutation SaveRoadmapItem($id: ID, $input: RoadmapItemInput!) { saveRoadmapItem(id: $id, input: $input) { ...RoadmapFields } }
`;
export const DELETE_ROADMAP_ITEM = gql`
  mutation DeleteRoadmapItem($id: ID!) { deleteRoadmapItem(id: $id) }
`;
export const BUNDLE_BADGE = gql`
  query BundleBadge { me { id role packageFrame bundleBadgeHidden } }
`;
export const SET_BUNDLE_BADGE_HIDDEN = gql`
  mutation SetBundleBadgeHidden($hidden: Boolean!) { setBundleBadgeHidden(hidden: $hidden) { id bundleBadge packageFrame bundleBadgeHidden } }
`;
