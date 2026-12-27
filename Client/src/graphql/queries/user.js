import { WORK_CLASSIFICATION_FIELDS } from '../classification';
import { gql } from '@apollo/client';

export const GET_BOOK_VIEWER = gql`
  query GetBookViewer($id: ID!) {
    getUserById(id: $id) { id role savedBooks { id } }
  }
`;

export const PROFILE_BOOK_FIELDS = gql`
  ${WORK_CLASSIFICATION_FIELDS}
  fragment ProfileBookFields on Book {
    publicPath
    kind printedAuthor publisher publicationYear isbn
    status id title
    author { id fullName username profilePicture }
    imageUrl
    ...WorkClassificationFields
    description
    stats { views shares likes }
    pageCount
  }
`;

// Keep the initial profile and the optional saved library in separate requests.
// Both book lists together exceed the server's nested-list operation budget.
export const GET_USER_BY_ID = gql`
  ${PROFILE_BOOK_FIELDS}
    query GetUserById($id:ID!){
        getUserById(id: $id){
          followStatus
          blockedByMe
          canViewProfile
          canViewLibrary
          canViewFollowList
          canMessage
          isSearchIndexable
          weeklyWritingWords
          bundleBadge
          packageFrame
          usernameChangeAvailableAt
          privacySettings { isProfilePublic isLibraryPublic isFollowListPublic allowMessages showInSearchEngines authorCanSeeReading showFriendHighlights }
          notificationSettings { newFollower mentionInSession mentionInComment bookComment bookLike quoteLike sessionReply }
          authorSettings { copyrightNote weeklyWordGoal preferredGenres }
          id,
          username,
          fullName,
          email,
          role,
          usersBooks {
            ...ProfileBookFields
          },
          bio,
          profilePicture,
          contactDetails { kind value url visibility }
          createdAt,
          followers{
            id
            username
            profilePicture
            fullName
          },
          following{
            id
            username
            profilePicture
            fullName
          },
        }
}
`;

export const GET_PROFILE_SAVED_BOOKS = gql`
  ${PROFILE_BOOK_FIELDS}
  query GetProfileSavedBooks($id: ID!) {
    getUserById(id: $id) {
      id
      savedBooks { ...ProfileBookFields }
    }
  }
`;

export const ME_QUERY = gql`
  query Me {
    me {
      id
      email
      role
    }
  }
`;



export const GET_ALL_USERS = gql`
  query GetAllUsers{
    getAllUsers {
      id,
      username,
      email,
      bio
      role
      authorSettings { copyrightNote }
    }
  }
`;


// Live username check for registration and profile forms (rate limited on the server).
export const CHECK_USERNAME_AVAILABILITY = gql`
  query CheckUsernameAvailability($username: String!, $fullName: String) {
    checkUsernameAvailability(username: $username, fullName: $fullName) {
      username available reason suggestions
    }
  }
`;

// Private to the member; nothing here is part of a profile.
export const MY_ACCOUNT = gql`
  query MyAccount {
    me { id isVerified birthDate birthDateNeeded canCorrectBirthDate }
  }
`;
