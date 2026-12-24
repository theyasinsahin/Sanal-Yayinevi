import { gql } from '@apollo/client';

export const LIKE_BOOK_MUTATION = gql`
  mutation LikeBook($bookId: ID!) {
    likeBook(bookId: $bookId) {
      publicPath
      id
      stats {
        likes
        views
      }
      likedBy
      likedByViewer
    }
  }
`;

export const INCREMENT_BOOK_VIEW_MUTATION = gql`
  mutation IncrementBookViews($id: ID!) {
    incrementBookViews(id: $id) {
      publicPath
      id
      stats {
        views
      }
    }
  }
`;

export const DELETE_BOOK_MUTATION = gql`
  mutation DeleteBook($id: ID!) {
    deleteBook(id: $id) {
      code
      message
    }
  }
`;

export const CREATE_BOOK_MUTATION = gql`
    mutation CreateBook($title:String!, $classification:ClassificationInput!, $description:String!, $imageUrl:String!, $maskPersonalInfo:Boolean){
        createBook(title:$title, classification:$classification, description:$description, imageUrl:$imageUrl, maskPersonalInfo:$maskPersonalInfo){
          publicPath
            id,
            title,
            description,
            authorId,
            comments{
                id
            },
            chapters{
                id
            },
        }
    }
`;

export const UPDATE_BOOK_STATUS_MUTATION = gql`
  mutation UpdateBookStatus(
    $bookId: ID!
    $status: String!
    $fundingTarget: Float
    $printConfig: PrintConfigInput # Backend'de tanımladığımız Input Type ismi
  ) {
    updateBookStatus(
      bookId: $bookId
      status: $status
      fundingTarget: $fundingTarget
      printConfig: $printConfig
    ) {
      publicPath
      id
      title
      status
      digitalStatus
      writingStatus
      fundingTarget
      currentFunding
      backerCount
      printConfig {
        paperType
        coverType
        dimension
        estimatedPageCount
      }
    }
  }
`;

export const UPDATE_BOOK_COVER = gql`
  mutation UpdateBookCover($bookId: ID!, $imageUrl: String!) {
    updateBook(bookId: $bookId, imageUrl: $imageUrl) { id imageUrl }
  }
`;
