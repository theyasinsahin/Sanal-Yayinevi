// Fills the Docker development database with realistic, clearly fictional demo content
// so every screen can be reviewed with data. Development only (Docker guard below).
//
//   ./dev demo            add demo content (safe to repeat; existing demo records are kept)
//   ./dev demo --remove   delete exactly the demo records and nothing else
//
// Every demo document has an _id in a reserved range (first byte 0xd3), so removal never
// touches real data. No payment, campaign or ledger records are created.
import '../config/environment.js';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import User from '../models/user.js';
import Book from '../models/book.js';
import Chapter from '../models/chapter.js';
import Comment from '../models/comment.js';
import ParagraphComment from '../models/paragraphComment.js';
import Quote from '../models/quote.js';
import QuoteComment from '../models/quoteComment.js';
import Session from '../models/session.js';
import SessionEntry from '../models/sessionEntry.js';
import Conversation from '../models/conversation.js';
import Message from '../models/message.js';
import Notification from '../models/notification.js';
import PointEvent from '../models/pointEvent.js';
import UserScore from '../models/userScore.js';
import UserBadge from '../models/userBadge.js';
import Badge from '../models/badge.js';
import ReadingProgress from '../models/readingProgress.js';
import Bookmark from '../models/bookmark.js';
import PrintedBookReading from '../models/printedBookReading.js';
import Genre from '../models/genre.js';
import Term from '../models/classificationTerm.js';
import { assertDockerDevelopment } from '../config/dockerDevelopment.js';
import { seedDevelopmentReferenceData } from '../services/developmentReferenceData.js';
import * as demo from '../data/demoContent.js';

const REMOVABLE = [User, Book, Chapter, Comment, ParagraphComment, Quote, QuoteComment, Session, SessionEntry,
  Conversation, Message, Notification, PointEvent, UserScore, UserBadge, ReadingProgress, Bookmark, PrintedBookReading];
const lower = new mongoose.Types.ObjectId('d30000000000000000000000');
const upper = new mongoose.Types.ObjectId('d40000000000000000000000');
const KIND = { user: 1, book: 2, chapter: 3, comment: 4, pcomment: 5, quote: 6, qcomment: 7, session: 8, entry: 9, conv: 10,
  message: 11, notif: 12, point: 13, score: 14, ubadge: 15, progress: 16, bookmark: 17, reading: 18 };
const oid = (kind, n) => new mongoose.Types.ObjectId('d3' + KIND[kind].toString(16).padStart(2, '0') + n.toString(16).padStart(20, '0'));
const when = (daysAgo, hour = 10, minute = 0) => {
  const date = new Date(); date.setUTCDate(date.getUTCDate() - daysAgo); date.setUTCHours(hour, minute, 0, 0); return date;
};
const plain = html => html.replace(/<[^>]*>/gu, ' ').replace(/\s+/gu, ' ').trim();
const words = html => plain(html).split(' ').filter(Boolean).length;
const paragraphs = text => text.trim().split(/\n\s*\n/u).map(part => part.replace(/\s+/gu, ' ').trim());
const sentences = paragraph => paragraph.split(/(?<=[.!?])\s+(?=[A-ZÇĞİÖŞÜ“])/u);
// A sentence that opens with a spoken line becomes just the spoken words.
const quoted = sentence => {
  const spoken = sentence.match(/^“(.+?)”/u);
  if (!spoken) return sentence;
  const inner = spoken[1].replace(/[,;:]$/u, '');
  return /[.!?]$/u.test(inner) ? inner : inner + '.';
};
const image = name => name ? `/dev-covers/${name}.jpg` : '';

async function put(Model, _id, doc) {
  await Model.updateOne({ _id }, { $setOnInsert: doc }, { upsert: true, timestamps: false, runValidators: true, setDefaultsOnInsert: true });
}

export async function removeDemoContent() {
  const removed = {};
  for (const Model of REMOVABLE) removed[Model.modelName] = (await Model.deleteMany({ _id: { $gte: lower, $lt: upper } })).deletedCount;
  return removed;
}

function isbn13(prefix12) {
  const sum = [...prefix12].reduce((total, digit, index) => total + Number(digit) * (index % 2 ? 3 : 1), 0);
  return prefix12 + ((10 - sum % 10) % 10);
}

export async function seedDemoContent(password) {
  if (typeof password !== 'string' || password.length < 12) throw new Error('DEV_SEED_PASSWORD (12+ characters) is required.');
  await Promise.all([User.init(), Book.init(), Chapter.init(), Quote.init(), PointEvent.init(), Notification.init()]);
  await seedDevelopmentReferenceData();
  const hashed = await bcrypt.hash(password, 10);

  // ── classification lookups (never guessed: missing codes fail loudly) ──
  const terms = await Term.find({ isActive: true, kind: { $in: ['FORMAT', 'FEATURE', 'AUDIENCE', 'WARNING'] } }).select('_id kind slug').lean();
  const term = (kind, slug) => {
    const found = terms.find(item => item.kind === kind && item.slug === slug);
    if (!found) throw new Error(`Sınıflandırma terimi bulunamadı: ${kind}/${slug}. ./dev seed çalıştırın.`);
    return found._id;
  };
  const genreRows = await Genre.find({ classificationVersion: 1, isActive: true }).select('_id slug').lean();
  const genre = slug => {
    const found = genreRows.find(item => item.slug === slug);
    if (!found) throw new Error(`Tür bulunamadı: ${slug}`);
    return found._id;
  };

  // ── users ──
  const personIndex = new Map(demo.people.map((person, index) => [person.key, index]));
  const userId = key => { if (!personIndex.has(key)) throw new Error('Unknown demo user ' + key); return oid('user', personIndex.get(key) + 1); };
  const followers = new Map(demo.people.map(person => [person.key, []]));
  const following = new Map(demo.people.map(person => [person.key, []]));
  for (const [follower, followed] of demo.follows) { followers.get(followed).push(userId(follower)); following.get(follower).push(userId(followed)); }
  const bookIndex = new Map(demo.books.map((book, index) => [book.key, index]));
  const bookId = key => { if (!bookIndex.has(key)) throw new Error('Unknown demo book ' + key); return oid('book', bookIndex.get(key) + 1); };
  const saved = { baris: ['liman', 'kat', 'fener'], zeynep: ['liman', 'okuma', 'piyano'], nehir: ['mektuplar', 'masal'], cem: ['kat', 'mars'] };
  const followedBooks = { baris: ['mars', 'mektuplar'], zeynep: ['mars'], cem: ['mars', 'yagmur'], nehir: ['masal'] };
  const authorsBooks = new Map();
  for (const book of demo.books) authorsBooks.set(book.author, [...(authorsBooks.get(book.author) || []), bookId(book.key)]);

  for (const [index, person] of demo.people.entries()) {
    const joined = when(95 - index * 4, 9, index);
    await put(User, userId(person.key), {
      username: person.username, fullName: person.fullName, email: `${person.key}@${demo.demoEmailDomain}`,
      password: hashed, bio: person.bio, profilePicture: image(person.avatar), role: person.role,
      isVerified: true, isActive: true, createdAt: joined, updatedAt: joined, lastLogin: when(index % 3),
      followers: followers.get(person.key), following: following.get(person.key),
      usersBooks: authorsBooks.get(person.key) || [],
      savedBooks: (saved[person.key] || []).map(bookId), followedBooks: (followedBooks[person.key] || []).map(bookId),
      ...(person.privateProfile ? { privacySettings: { isProfilePublic: false, isLibraryPublic: false, isFollowListPublic: false, allowMessages: 'followers', showInSearchEngines: false } } : {}),
      ...(person.salon ? { sessionCreationAccess: { status: 'APPROVED', reason: 'Örnek hesap', requestedAt: joined, reviewedAt: joined, revision: 1 } } : {}),
    });
  }

  // ── books and chapters ──
  const chapterRefs = new Map();            // bookKey -> [{ id, title, paragraphs, pageStart }]
  let chapterCounter = 0;
  for (const [index, book] of demo.books.entries()) {
    const id = oid('book', index + 1);
    const created = when(book.daysAgo, 9, 30);
    const refs = [];
    let pages = 0;
    for (const [position, chapter] of book.chapters.entries()) {
      chapterCounter += 1;
      const chapterPars = paragraphs(chapter.text);
      const html = chapterPars.map(part => `<p>${part}</p>`).join('');
      const pageCount = Math.max(2, Math.round(words(html) / 40));
      const chapterId = oid('chapter', chapterCounter);
      const hidden = book.key === 'kat' && position === 3;
      const chapterDate = when(Math.max(0, book.daysAgo - position * 3), 12, position);
      await put(Chapter, chapterId, {
        bookId: id, authorId: userId(book.author), title: chapter.title, content: html, wordCount: words(html), pageCount,
        isHidden: hidden, createdAt: chapterDate, updatedAt: chapterDate,
      });
      refs.push({ id: chapterId, title: chapter.title, paragraphs: chapterPars, pageStart: pages + 1 });
      pages += pageCount;
    }
    chapterRefs.set(book.key, refs);
    const likedBy = demo.people.filter(person => person.role === 'USER' && person.key !== book.author)
      .slice(0, Math.min(8, Math.ceil(book.likes / 40))).map(person => userId(person.key));
    const published = book.status !== 'DRAFT';
    await put(Book, id, {
      title: book.title, description: book.description, authorId: userId(book.author), imageUrl: book.cover, pageCount: pages,
      formatId: term('FORMAT', book.format), genreIds: book.genres.map(genre),
      narrativeFeatureIds: (book.features || []).map(slug => term('FEATURE', slug)),
      targetAudienceId: term('AUDIENCE', book.audience), contentWarningIds: (book.warnings || []).map(slug => term('WARNING', slug)),
      classificationStatus: 'COMPLETE', classificationVersion: 1,
      status: book.status, digitalStatus: published ? 'PUBLISHED' : 'DRAFT', writingStatus: book.status === 'COMPLETED' ? 'COMPLETED' : 'WRITING',
      ...(book.status === 'COMPLETED' ? { completedAt: when(Math.max(1, book.daysAgo - 20)) } : {}),
      chapters: refs.map(ref => ref.id), stats: { views: book.views, likes: book.likes, shares: book.shares }, likedBy,
      publishDate: created, createdAt: created, updatedAt: when(Math.max(0, book.daysAgo - 10)),
    });
  }

  // ── comments, paragraph comments ──
  let commentCounter = 0;
  for (const item of demo.comments) {
    commentCounter += 1;
    const rootId = oid('comment', commentCounter);
    const replyIds = [];
    for (const reply of item.replies) {
      commentCounter += 1;
      const replyId = oid('comment', commentCounter);
      replyIds.push(replyId);
      await put(Comment, replyId, { userId: userId(reply.by), bookId: bookId(item.book), content: reply.text, date: when(reply.daysAgo, 18), parentId: rootId, likedBy: [userId(item.by)] });
    }
    await put(Comment, rootId, { userId: userId(item.by), bookId: bookId(item.book), content: item.text, date: when(item.daysAgo, 17),
      likedBy: item.likes.map(userId), replies: replyIds });
  }
  for (const [index, [key, chapterIndex, paragraphIndex, by, text, likes]] of demo.paragraphComments.entries()) {
    const chapter = chapterRefs.get(key)?.[chapterIndex];
    if (!chapter || !chapter.paragraphs[paragraphIndex]) throw new Error(`Paragraf yorumu geçersiz: ${key}/${chapterIndex}/${paragraphIndex}`);
    await put(ParagraphComment, oid('pcomment', index + 1), { bookId: bookId(key), chapterId: chapter.id, userId: userId(by), paragraphIndex,
      content: text, likedBy: likes.map(userId), createdAt: when(8 + index, 20), updatedAt: when(8 + index, 20) });
  }

  // ── quotes (cut verbatim from chapter text), reposts, quote comments ──
  const quoteIds = [];
  for (const [index, quote] of demo.quotes.entries()) {
    const [key, chapterIndex, paragraphIndex, sentenceIndex] = quote.at;
    const chapter = chapterRefs.get(key)?.[chapterIndex];
    const sentence = chapter && sentences(chapter.paragraphs[paragraphIndex] || '')[sentenceIndex];
    if (!sentence) throw new Error(`Alıntı konumu geçersiz: ${quote.at.join('/')}`);
    const text = quoted(sentence);
    const id = oid('quote', index + 1);
    quoteIds.push(id);
    const reposters = demo.reposts.filter(([, original]) => original === index).map(([by]) => userId(by));
    await put(Quote, id, { text, normalizedText: text.toLocaleLowerCase('tr-TR').replace(/\s+/gu, ' '), note: quote.note, visibility: quote.privateQuote ? 'PRIVATE' : 'PUBLIC',
      userId: userId(quote.by), bookId: bookId(key), chapterId: chapter.id, chapterTitle: chapter.title, chapterIndex,
      pageNumber: chapter.pageStart + Math.min(paragraphIndex, 1), likedBy: quote.likes.map(userId), repostedBy: reposters,
      isSpoiler: Boolean(quote.spoiler), createdAt: when(quote.daysAgo, 21), updatedAt: when(quote.daysAgo, 21) });
  }
  for (const [index, [by, originalIndex, comment]] of demo.reposts.entries()) {
    const original = demo.quotes[originalIndex];
    const [key, chapterIndex, paragraphIndex, sentenceIndex] = original.at;
    const chapter = chapterRefs.get(key)[chapterIndex];
    const text = quoted(sentences(chapter.paragraphs[paragraphIndex])[sentenceIndex]);
    await put(Quote, oid('quote', demo.quotes.length + index + 1), { text, normalizedText: text.toLocaleLowerCase('tr-TR').replace(/\s+/gu, ' '),
      note: '', visibility: 'PUBLIC', userId: userId(by), bookId: bookId(key), chapterId: chapter.id, chapterTitle: chapter.title, chapterIndex,
      pageNumber: chapter.pageStart, isRepost: true, originalQuoteId: quoteIds[originalIndex], repostComment: comment, likedBy: [userId(original.by)],
      createdAt: when(Math.max(0, original.daysAgo - 2), 9), updatedAt: when(Math.max(0, original.daysAgo - 2), 9) });
  }
  for (const [index, item] of demo.quoteComments.entries()) {
    await put(QuoteComment, oid('qcomment', index + 1), { quoteId: quoteIds[item.quote], userId: userId(item.by), content: item.text,
      createdAt: when(3 + index, 15), updatedAt: when(3 + index, 15) });
  }

  // ── reading rooms ──
  let entryCounter = 0;
  for (const [index, session] of demo.sessions.entries()) {
    const id = oid('session', index + 1);
    const participants = new Set(session.entries.map(entry => entry.by));
    await put(Session, id, { title: session.title, description: session.description, type: session.type, tags: session.tags,
      createdBy: userId(session.by), coverImageUrl: image(session.cover), isActive: true, participantCount: participants.size,
      ...(session.type === 'PRIVATE' ? { accessCode: hashed } : {}), createdAt: when(session.daysAgo, 19), updatedAt: when(session.daysAgo, 19) });
    for (const [position, entry] of session.entries.entries()) {
      entryCounter += 1;
      const created = when(Math.max(0, session.daysAgo - Math.floor(position / 2)), 19 + position % 3, 10 * position);
      await put(SessionEntry, oid('entry', entryCounter), { sessionId: id, userId: userId(entry.by), content: entry.text, likedBy: entry.likes.map(userId), createdAt: created, updatedAt: created });
    }
  }

  // ── conversations ──
  let messageCounter = 0;
  for (const [index, conversation] of demo.conversations.entries()) {
    const convId = oid('conv', index + 1);
    const ids = [];
    for (const [position, message] of conversation.messages.entries()) {
      messageCounter += 1;
      const messageId = oid('message', messageCounter);
      ids.push(messageId);
      const created = when(conversation.daysAgo, 18, position * 6);
      let attachedQuoteId = null, attachedBookId = null;
      if (message.type === 'QUOTE') attachedQuoteId = quoteIds[message.quote];
      if (message.type === 'BOOK') attachedBookId = bookId(message.book);
      await put(Message, messageId, { conversationId: convId, senderId: userId(message.by), content: message.text, type: message.type || 'TEXT',
        attachedQuoteId, attachedBookId, lastMessageAt: created, createdAt: created, updatedAt: created });
    }
    const last = conversation.messages.at(-1);
    const unread = conversation.unreadFor && userId(conversation.unreadFor);
    await put(Conversation, convId, { participants: conversation.between.map(userId), lastMessage: ids.at(-1),
      unreadCounts: unread && last.by !== conversation.unreadFor ? { [String(unread)]: 2 } : {},
      createdAt: when(conversation.daysAgo + 1), updatedAt: when(conversation.daysAgo, 18, conversation.messages.length * 6) });
  }

  // ── notifications ──
  for (const [index, item] of demo.notifications.entries()) {
    await put(Notification, oid('notif', index + 1), { userId: userId(item.to), type: item.type, title: item.title, message: item.message,
      icon: item.icon, isRead: item.read, meta: {}, dedupKey: `demo:${index + 1}`, createdAt: when(item.daysAgo, 8, index), updatedAt: when(item.daysAgo, 8, index) });
  }

  // ── scores, point events (daily/weekly/monthly leaderboards) and earned badges ──
  const plan = { aylin: 640, baris: 580, zeynep: 510, selin: 470, nehir: 390, cem: 330, kerem: 300, deniz: 260, mert: 230, ela: 180, onur: 120 };
  const shape = [[0, .14], [2, .22], [8, .26], [20, .22], [45, .16]];
  const actions = ['READING', 'COMMENT', 'QUOTE', 'SESSION', 'PUBLISH'];
  let pointCounter = 0;
  const statsFor = key => ({
    quotesCreated: demo.quotes.filter(quote => quote.by === key).length + demo.reposts.filter(([by]) => by === key).length,
    commentsCreated: demo.comments.filter(item => item.by === key).length + demo.comments.flatMap(item => item.replies).filter(reply => reply.by === key).length,
    repostsCreated: demo.reposts.filter(([by]) => by === key).length,
    booksPublished: demo.books.filter(book => book.author === key && book.status !== 'DRAFT').length,
    chaptersAdded: demo.books.filter(book => book.author === key).reduce((sum, book) => sum + book.chapters.length, 0),
    minutesRead: { baris: 540, zeynep: 260, nehir: 180, cem: 120, selin: 90 }[key] || 30,
    sessionEntriesCreated: demo.sessions.flatMap(session => session.entries).filter(entry => entry.by === key).length,
  });
  const badges = await Badge.find().lean();
  let badgeCounter = 0;
  for (const [index, [key, total]] of Object.entries(plan).entries()) {
    let sum = 0;
    for (const [position, [daysAgo, share]] of shape.entries()) {
      pointCounter += 1;
      const points = position === shape.length - 1 ? total - sum : Math.round(total * share);
      sum += points;
      await put(PointEvent, oid('point', pointCounter), { userId: userId(key), points, action: actions[(index + position) % actions.length],
        sourceId: `demo:${key}:${position}`, createdAt: when(daysAgo, 7 + position, index), updatedAt: when(daysAgo, 7 + position, index) });
    }
    const stats = statsFor(key);
    await put(UserScore, oid('score', index + 1), { userId: userId(key), totalPoints: total, stats, createdAt: when(60), updatedAt: when(0) });
    for (const badge of badges) {
      if ((stats[badge.condition?.stat] ?? 0) >= (badge.condition?.threshold ?? Infinity)) {
        badgeCounter += 1;
        await put(UserBadge, oid('ubadge', badgeCounter), { userId: userId(key), badgeId: badge._id, earnedAt: when(10 + badgeCounter % 20), createdAt: when(10 + badgeCounter % 20), updatedAt: when(10 + badgeCounter % 20) });
      }
    }
  }

  // ── reading progress and bookmarks ──
  const progress = [
    ['baris', 'liman', 4, true], ['baris', 'kat', 2, false], ['baris', 'mars', 1, false], ['zeynep', 'liman', 3, false], ['zeynep', 'okuma', 3, true],
    ['cem', 'kat', 4, true], ['cem', 'mars', 2, false], ['nehir', 'liman', 2, false], ['nehir', 'masal', 3, true], ['onur', 'kat', 3, false],
  ];
  for (const [index, [by, key, done, finished]] of progress.entries()) {
    const refs = chapterRefs.get(key);
    const completed = refs.slice(0, Math.min(done, refs.length));
    await put(ReadingProgress, oid('progress', index + 1), { userId: userId(by), bookId: bookId(key), lastChapterId: completed.at(-1).id,
      completedChapters: finished ? refs.map(ref => ref.id) : completed.slice(0, -1).map(ref => ref.id), isCompleted: finished && done >= refs.length,
      lastReadAt: when(index % 6, 22), createdAt: when(10 + index), updatedAt: when(index % 6, 22) });
  }
  for (const [index, [by, key, chapterIndex, paragraphIndex]] of [['baris', 'mars', 1, 1], ['nehir', 'liman', 1, 2], ['zeynep', 'liman', 2, 1], ['cem', 'mars', 1, 0]].entries()) {
    const ref = chapterRefs.get(key)[chapterIndex];
    await put(Bookmark, oid('bookmark', index + 1), { userId: userId(by), bookId: bookId(key), chapterId: ref.id, chapterIndex, paragraphIndex, chapterTitle: ref.title,
      createdAt: when(index + 1), updatedAt: when(index + 1) });
  }

  // ── printed catalog (fictional records) ──
  const printedBase = demo.books.length;
  for (const [index, printed] of demo.printedBooks.entries()) {
    const created = when(120 - index * 3, 10);
    await put(Book, oid('book', printedBase + index + 1), { kind: 'PRINTED', status: 'PUBLISHED', publicationStatus: 'APPROVED', title: printed.title,
      printedAuthor: printed.author, publisher: printed.publisher, publicationYear: printed.year, pageCount: printed.pages, editionNumber: printed.edition,
      isbn: isbn13(`97862599${String(1000 + index)}`), recognitionScore: printed.score, imageUrl: image(printed.cover),
      description: `${printed.title}, ${printed.author} imzalı kurgusal bir örnek kayıttır. Gerçek bir kitap, satış veya teslimat bilgisi içermez; yalnızca ekran tasarımlarını incelemek içindir.`,
      reviewedAt: created, createdAt: created, updatedAt: created });
  }
  await put(Book, oid('book', printedBase + demo.printedBooks.length + 1), { kind: 'PRINTED', status: 'PUBLISHED', publicationStatus: 'PENDING',
    title: 'Mavi Kapaklı Defter', printedAuthor: 'Okur Önerisi', publisher: 'Küçük Yayınlar', publicationYear: 2024, pageCount: 96,
    description: 'Bir okurun kataloğa eklenmesini önerdiği kurgusal örnek kayıt; yönetici incelemesini bekler.', submittedBy: userId('baris'),
    createdAt: when(2), updatedAt: when(2) });
  for (const [index, [by, printedIndex, rating, review, daysAgo]] of demo.printedReadings.entries()) {
    await put(PrintedBookReading, oid('reading', index + 1), { userId: userId(by), bookId: oid('book', printedBase + printedIndex + 1), rating, review,
      readAt: when(daysAgo), createdAt: when(daysAgo), updatedAt: when(daysAgo) });
  }

  return { users: demo.people.length, books: demo.books.length, printedBooks: demo.printedBooks.length + 1, chapters: chapterCounter,
    comments: commentCounter, quotes: demo.quotes.length + demo.reposts.length, sessions: demo.sessions.length, conversations: demo.conversations.length };
}

async function main() {
  assertDockerDevelopment();
  await mongoose.connect(process.env.MONGO_URI);
  try {
    if (process.argv.includes('--remove')) {
      console.log(JSON.stringify({ database: 'betik_dev', removed: await removeDemoContent() }));
    } else {
      const summary = await seedDemoContent(process.env.DEV_SEED_PASSWORD);
      console.log(JSON.stringify({ database: 'betik_dev', ...summary, loginEmails: demo.people.map(person => `${person.key}@${demo.demoEmailDomain}`), passwordPrinted: false }));
    }
  } finally { await mongoose.disconnect(); }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch(error => { console.error('Demo seed failed:', error.message); process.exitCode = 1; });
}
