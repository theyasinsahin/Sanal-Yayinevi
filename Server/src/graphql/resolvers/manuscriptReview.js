import * as reviews from '../../services/manuscriptReviewService.js';

export default {
  Query: {
    manuscriptReview: (_, args, context) => reviews.manuscriptReview(context, args),
    manuscriptReviewEstimate: (_, args, context) => reviews.manuscriptReviewEstimate(context, args),
    publisherManuscriptReview: (_, args, context) => reviews.publisherManuscriptReview(context, args),
  },
  Mutation: {
    setManuscriptReviewConsent: (_, args, context) => reviews.setManuscriptReviewConsent(context, args),
    requestManuscriptReview: (_, args, context) => reviews.requestManuscriptReview(context, args),
    setManuscriptReviewSharing: (_, args, context) => reviews.setManuscriptReviewSharing(context, args),
    saveManuscriptEditorScore: (_, args, context) => reviews.saveManuscriptEditorScore(context, args),
  },
};
