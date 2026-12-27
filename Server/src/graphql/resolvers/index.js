import publicUrlResolvers from './publicUrl.js';
import mentionResolvers from './mention.js';
import publisherResolvers from './publisher.js';
import publishingResolvers from './publishing.js';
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
import bookExportResolvers from './bookExport.js';
import notebookResolvers from './notebook.js';
import weeklyReportResolvers from './weeklyReport.js';
import yearInReviewResolvers from './yearInReview.js';
import readerPackageResolvers from './readerPackage.js';
import bundleResolvers from './bundle.js';
import readingShelfResolvers from './readingShelf.js';
import communityResolvers from './community.js';
import mobileAppResolvers from './mobileApp.js';
import chapterMusicResolvers from './chapterMusic.js';
import userResolvers from "./user.js";
import bookResolvers from "./book.js";
import chapterResolvers from "./chapter.js";
import commentResolvers from "./comment.js";
import genreResolvers from "./genre.js";
import quoteResolvers from "./quote.js";
import scoreResolvers from "./score.js";
import recommendationResolvers from "./recommendation.js";
import messageResolvers from "./message.js";
import sessionResolvers from "./session.js";
import sessionAccessResolvers from './sessionAccess.js';
import subscriptionResolvers from './subscription.js';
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
    publishingResolvers,
    classificationResolvers,
    adminResolvers,
    catalogResolvers,
    publicUrlResolvers,
    socialShareResolvers,
    printedBookResolvers,
    printedReadingResolvers,
    readingShelfResolvers,
    bookExportResolvers,
    notebookResolvers,
    weeklyReportResolvers,
    yearInReviewResolvers,
    readerPackageResolvers,
    bundleResolvers,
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
    commentResolvers,
    genreResolvers,
    quoteResolvers,
    scoreResolvers,
    recommendationResolvers,
    messageResolvers,
    sessionResolvers,
    sessionAccessResolvers,
    subscriptionResolvers,
    commonResolvers,
    paragraphCommentResolvers,
    bookmarkResolvers,
    bookFollowResolvers
];
