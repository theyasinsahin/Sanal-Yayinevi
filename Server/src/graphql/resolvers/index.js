import publicUrlResolvers from './publicUrl.js';
import mentionResolvers from './mention.js';
import publisherResolvers from './publisher.js';
import adminResolvers from './admin.js';
import aiResolvers from './ai.js';
import manuscriptReviewResolvers from './manuscriptReview.js';
import readerInsightsResolvers from './readerInsights.js';
import moderationResolvers from './moderation.js';
import classificationResolvers from './classification.js';
import catalogResolvers from './catalog.js';
import followRequestResolvers from './followRequest.js';
import userBlockResolvers from './userBlock.js';
import sharedHighlightResolvers from './sharedHighlight.js';
import socialShareResolvers from './socialShare.js';
import printedBookResolvers from './printedBook.js';
import printedReadingResolvers from './printedReading.js';
import readingShelfResolvers from './readingShelf.js';
import printFundingResolvers from './printFunding.js';
import communityResolvers from './community.js';
import mobileAppResolvers from './mobileApp.js';
import chapterMusicResolvers from './chapterMusic.js';
import userResolvers from "./user.js";
import bookResolvers from "./book.js";
import chapterResolvers from "./chapter.js";
import transactionResolvers from "./transaction.js";
import commentResolvers from "./comment.js";
import genreResolvers from "./genre.js";
import quoteResolvers from "./quote.js";
import scoreResolvers from "./score.js";
import recommendationResolvers from "./recommendation.js";
import messageResolvers from "./message.js";
import sessionResolvers from "./session.js";
import sessionAccessResolvers from './sessionAccess.js';
import commonResolvers from "./common.js";
import paragraphCommentResolvers from "./paragraphComment.js";
import bookmarkResolvers from "./bookmark.js";
import bookFollowResolvers from "./bookFollow.js";
import authorSubscriptionResolvers from './authorSubscription.js';


// Tüm resolver modüllerini bir dizi içine koyup gönderiyoruz.
// schema.js içindeki mergeResolvers bunları otomatik birleştirecek.
export default [
    authorSubscriptionResolvers,
    mentionResolvers,
    chapterMusicResolvers,
    publisherResolvers,
    classificationResolvers,
    printFundingResolvers,
    adminResolvers,
    catalogResolvers,
    publicUrlResolvers,
    socialShareResolvers,
    printedBookResolvers,
    printedReadingResolvers,
    readingShelfResolvers,
    followRequestResolvers,
    userBlockResolvers,
    sharedHighlightResolvers,
    moderationResolvers,
    aiResolvers,
    readerInsightsResolvers,
    manuscriptReviewResolvers,
    communityResolvers,
    mobileAppResolvers,
    userResolvers,
    bookResolvers,
    chapterResolvers,
    transactionResolvers,
    commentResolvers,
    genreResolvers,
    quoteResolvers,
    scoreResolvers,
    recommendationResolvers,
    messageResolvers,
    sessionResolvers,
    sessionAccessResolvers,
    commonResolvers,
    paragraphCommentResolvers,
    bookmarkResolvers,
    bookFollowResolvers
];
