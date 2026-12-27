import { gql } from '@apollo/client';

export const PUBLISHER_CATALOG = gql`
  query PublisherCatalog($page: Int!, $limit: Int!, $search: String!) {
    publisherCatalog(page: $page, limit: $limit, search: $search) {
      total page totalPages refreshedAt
      items {
        id urlSlug title imageUrl authorName writingStatus publishDate hasManuscriptReview
      }
    }
  }
`;
