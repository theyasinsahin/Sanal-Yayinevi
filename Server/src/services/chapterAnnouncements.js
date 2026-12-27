import Chapter from '../models/chapter.js';
import User from '../models/user.js';
import { notifyBookFollowers } from './bookFollowService.js';
import { notifyAuthorSubscribers } from './authorSubscriptionService.js';
import { digitalState } from './bookPublicationService.js';

/** Tells whoever follows the book, or rang the bell of its author, about a chapter that readers can open. */
export async function announceChapter(chapter, book) {
  await notifyBookFollowers(book._id, chapter.title, book.title, chapter._id);
  if (digitalState(book) !== 'PUBLISHED') return;
  // Those who already follow the book got the notice above, so the bell skips them.
  const followers = await User.find({ followedBooks: book._id }).select('_id').lean();
  await notifyAuthorSubscribers(book.authorId, 'newChapter', { subjectId: String(chapter._id), bookId: book._id, skipUserIds: followers.map(follower => follower._id),
    title: `${book.title} — yeni bölüm`, message: `"${chapter.title}" bölümü eklendi.`, meta: { chapterId: String(chapter._id), chapterTitle: chapter.title, bookTitle: book.title } });
}

/** For a chapter that was made while hidden: the first opening tells people, hiding and opening it again does not. */
export async function announceOnce(chapter, book) {
  const { modifiedCount } = await Chapter.updateOne({ _id: chapter._id, announcePending: true }, { $unset: { announcePending: 1 } }, { timestamps: false });
  if (!modifiedCount || digitalState(book) !== 'PUBLISHED') return;
  // The chapter is saved and open by now; a notice that fails must not look like a failed save.
  await announceChapter(chapter, book).catch(error => console.error('Bölüm bildirimi gönderilemedi:', error.message));
}
