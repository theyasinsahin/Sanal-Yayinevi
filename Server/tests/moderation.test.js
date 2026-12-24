import { jest } from '@jest/globals';
import { graphql } from 'graphql';
import schema from '../src/graphql/schema.js';
import { connect, clearDatabase, closeDatabase } from './db.js';
import AdminAudit from '../src/models/adminAudit.js';
import Book from '../src/models/book.js';
import Chapter from '../src/models/chapter.js';
import ClassificationTerm from '../src/models/classificationTerm.js';
import Comment from '../src/models/comment.js';
import ContentReport from '../src/models/contentReport.js';
import Conversation from '../src/models/conversation.js';
import Message from '../src/models/message.js';
import ModerationCase from '../src/models/moderationCase.js';
import ModerationEvidence from '../src/models/moderationEvidence.js';
import Notification from '../src/models/notification.js';
import ParagraphComment from '../src/models/paragraphComment.js';
import PointEvent from '../src/models/pointEvent.js';
import Quote from '../src/models/quote.js';
import Session from '../src/models/session.js';
import SessionEntry from '../src/models/sessionEntry.js';
import User from '../src/models/user.js';
import { deleteAccountCompletely } from '../src/services/userService.js';

jest.setTimeout(60000);
let writer, admin, secondAdmin, readers, book, chapter;
beforeAll(connect);
afterAll(closeDatabase);
afterEach(clearDatabase);
beforeEach(async () => {
  const people = await User.create(['writer', 'admin', 'secondadmin', 'one', 'two', 'three', 'four'].map(username => ({ username, fullName: `${username} kisi`, email: `${username}@test.com`, password: 'hash', role: username.includes('admin') ? 'ADMIN' : 'USER' })));
  [writer, admin, secondAdmin, ...readers] = people;
  book = await Book.create({ title: 'Kitap', description: 'Bir roman', authorId: writer.id, status: 'WRITING', digitalStatus: 'PUBLISHED', imageUrl: 'https://example.com/a.jpg' });
  chapter = await Chapter.create({ title: 'Bir', bookId: book.id, authorId: writer.id, content: '<p>Metin</p>' });
});
const run = async (source, user, variables = {}) => graphql({ schema, source, variableValues: variables, contextValue: { user: user && await User.findById(user.id), User, Book, Chapter, Comment } });
const code = result => result.errors?.[0].extensions.code;
const comment = (content, user = readers[0], extra = '') => run(`mutation($bookId: ID!, $content: String!) { createComment(bookId: $bookId, content: $content ${extra}) { id content underReview } }`, user, { bookId: book.id, content });
const report = (targetType, targetId, user, reason = 'HARASSMENT') => run('mutation($targetType: ModerationTarget!, $targetId: ID!, $reason: ReportReason!) { reportContent(targetType: $targetType, targetId: $targetId, reason: $reason, note: "Uygunsuz") { alreadyReported } }', user, { targetType, targetId: String(targetId), reason });
const resolve = (record, action, note = 'Topluluk kurallarına aykırı', user = admin) => run('mutation($id: ID!, $action: ModerationAction!, $note: String) { resolveModerationCase(id: $id, action: $action, note: $note) { state resolution targetState } }', user, { id: String(record._id), action, note });
const appeal = (record, user = writer, text = 'Bu kararın yanlış olduğunu düşünüyorum.') => run('mutation($id: ID!, $text: String!) { appealModeration(id: $id, text: $text) { state canAppeal } }', user, { id: String(record._id), text });
const decideAppeal = (record, accept, user) => run('mutation($id: ID!, $accept: Boolean!) { resolveModerationAppeal(id: $id, accept: $accept, note: "Yeniden incelendi") { state resolution targetState appeal { sameReviewer } } }', user, { id: String(record._id), accept });

describe('writing', () => {
  test('a clear insult is rejected with a reason and nothing is saved', async () => {
    const result = await comment('0r0spu cocugu');
    expect(code(result)).toBe('CONTENT_BLOCKED');
    expect(result.errors[0].message).toMatch(/yayımlanamadı/);
    expect(await Comment.countDocuments()).toBe(0);
    expect(await ModerationCase.countDocuments()).toBe(0);
  });
  test('a threat is held: the writer sees it, nobody is notified and no points are paid until it is approved', async () => {
    const result = await comment('@writer seni öldüreceğim');
    expect(result.data.createComment.underReview).toBe(true);
    const record = await ModerationCase.findOne();
    expect(record).toMatchObject({ targetType: 'COMMENT', source: 'AUTO_LEXICON', decision: 'HOLD_FOR_REVIEW', state: 'OPEN', priority: 2 });
    expect(await Notification.countDocuments({ userId: writer.id })).toBe(0);
    expect(await PointEvent.countDocuments()).toBe(0);
    expect((await resolve(record, 'APPROVE', '')).data.resolveModerationCase).toEqual({ state: 'RESOLVED', resolution: 'APPROVED', targetState: 'VISIBLE' });
    expect(await PointEvent.countDocuments({ userId: readers[0].id, action: 'comment' })).toBe(1);
    expect(await AdminAudit.countDocuments({ resource: 'Comment', action: 'MODERATION_APPROVE' })).toBe(1);
  });
  test('personal details need a confirmation and are then saved masked', async () => {
    const text = 'Beni 0532 123 45 67 numarasından ara';
    const first = await comment(text);
    expect(code(first)).toBe('PERSONAL_INFO_CONFIRM');
    expect(first.errors[0].extensions.types).toEqual(['PHONE']);
    expect(await Comment.countDocuments()).toBe(0);
    const second = await comment(text, readers[0], ', maskPersonalInfo: true');
    expect(second.data.createComment.content).toBe('Beni [telefon gizlendi] numarasından ara');
  });
  test.each([
    ['reply', async bad => { const parent = await Comment.create({ userId: writer.id, bookId: book.id, content: 'Selam' }); return `replyToComment(bookId: "${book.id}", parentCommentId: "${parent.id}", content: "${bad}") { id }`; }],
    ['paragraph comment', bad => `addParagraphComment(bookId: "${book.id}", chapterId: "${chapter.id}", paragraphIndex: 0, content: "${bad}") { id }`],
    ['quote text', bad => `createQuote(bookId: "${book.id}", chapterId: "${chapter.id}", text: "${bad}") { id }`],
    ['quote note', bad => `createQuote(bookId: "${book.id}", chapterId: "${chapter.id}", text: "Metin", note: "${bad}") { id }`],
    ['repost comment', async bad => { const quote = await Quote.create({ text: 'Metin', normalizedText: 'metin', userId: writer.id, bookId: book.id }); return `repostQuote(originalQuoteId: "${quote.id}", repostComment: "${bad}") { id }`; }],
    ['quote comment', async bad => { const quote = await Quote.create({ text: 'Metin', normalizedText: 'metin', userId: writer.id, bookId: book.id }); return `addQuoteComment(quoteId: "${quote.id}", content: "${bad}") { id }`; }],
    ['room entry', async bad => { const room = await Session.create({ title: 'Oda', type: 'OPEN', createdBy: writer.id }); return `addSessionEntry(sessionId: "${room.id}", content: "${bad}") { id }`; }],
    ['room title', async bad => { await User.updateOne({ _id: readers[0].id }, { 'sessionCreationAccess.status': 'APPROVED' }); return `createSession(input: { title: "${bad}", type: OPEN }) { id }`; }],
    ['room description', async bad => { await User.updateOne({ _id: readers[0].id }, { 'sessionCreationAccess.status': 'APPROVED' }); return `createSession(input: { title: "Oda", description: "${bad}", type: OPEN }) { id }`; }],
    ['printed review', async bad => { const printed = await Book.create({ title: 'B', kind: 'PRINTED', publicationStatus: 'APPROVED', status: 'PUBLISHED' }); return `savePrintedBookReading(bookId: "${printed.id}", rating: 3, review: "${bad}") { id }`; }],
    ['bio', bad => `updateProfile(bio: "${bad}") { id }`],
    ['book title', async bad => { const own = await Book.create({ title: 'B', authorId: readers[0].id, status: 'DRAFT' }); return `updateBook(bookId: "${own.id}", title: "${bad}") { id }`; }],
    ['book description', async bad => { const own = await Book.create({ title: 'B', authorId: readers[0].id, status: 'DRAFT' }); return `updateBook(bookId: "${own.id}", description: "${bad}") { id }`; }],
  ])('%s passes through both checks', async (_, build) => {
    expect(code(await run(`mutation { ${await build('siktir git')} }`, readers[0]))).toBe('CONTENT_BLOCKED');
    const personal = await build('yaz: biri@example.com');
    expect(code(await run(`mutation { ${personal} }`, readers[0]))).toBe('PERSONAL_INFO_CONFIRM');
    const masked = personal.startsWith('createSession') ? personal.replace('type: OPEN', 'type: OPEN, maskPersonalInfo: true') : personal.replace(/\) \{ id \}$/, ', maskPersonalInfo: true) { id }');
    expect((await run(`mutation { ${masked} }`, readers[0])).errors).toBeUndefined();
  });
  test('a full name passes only through the word list', async () => {
    expect(code(await run('mutation { updateProfile(fullName: "Orospu Kişi") { id } }', readers[0]))).toBe('CONTENT_BLOCKED');
    expect((await run('mutation { updateProfile(fullName: "Deniz 05321234567") { id } }', readers[0])).errors).toBeUndefined();
  });
  test('an unchanged bio written earlier does not block other profile changes', async () => {
    await User.updateOne({ _id: readers[0].id }, { bio: 'eski@example.com' });
    expect((await run('mutation { updateProfile(bio: "eski@example.com", fullName: "Yeni Ad") { fullName } }', readers[0])).data.updateProfile.fullName).toBe('Yeni Ad');
  });
  test('private comments, private quotes, closed rooms and messages are not scanned', async () => {
    const reader = readers[0], bad = 'siktir git';
    const room = await Session.create({ title: 'Oda', type: 'FOLLOWERS_ONLY', createdBy: reader.id });
    const conversation = await Conversation.create({ participants: [reader.id, writer.id] });
    for (const mutation of [
      `addParagraphComment(bookId: "${book.id}", chapterId: "${chapter.id}", paragraphIndex: 0, visibility: PRIVATE, content: "${bad}") { id }`,
      `createQuote(bookId: "${book.id}", chapterId: "${chapter.id}", text: "${bad}", visibility: PRIVATE) { id }`,
      `addSessionEntry(sessionId: "${room.id}", content: "${bad}") { id }`,
      `sendMessage(input: { conversationId: "${conversation.id}", type: TEXT, content: "seni öldüreceğim" }) { id }`,
    ]) expect((await run(`mutation { ${mutation} }`, reader)).errors).toBeUndefined();
    expect(await ModerationCase.countDocuments()).toBe(0);
  });
  test('a held room entry reaches nobody', async () => {
    const room = await Session.create({ title: 'Oda', type: 'OPEN', createdBy: writer.id });
    const result = await run(`mutation { addSessionEntry(sessionId: "${room.id}", content: "seni öldüreceğim") { underReview } }`, readers[0]);
    expect(result.data.addSessionEntry.underReview).toBe(true);
    expect(await Notification.countDocuments({ userId: writer.id })).toBe(0);
    expect((await SessionEntry.findOne()).moderationState).toBe('HELD');
  });
});

describe('fiction', () => {
  const violent = `<p>${'Adam bıçakladı, sonra işkence etti, ceset yerdeydi, kan gölü oldu. '.repeat(3)}</p><p>${'Siktir git dedi. '.repeat(4)}</p>`;
  test('a violent, foul-mouthed chapter stays public and its author gets warning suggestions', async () => {
    await ClassificationTerm.create([['siddet', 'Şiddet'], ['agir-dil', 'Ağır Dil'], ['bagimlilik', 'Bağımlılık']].map(([slug, name]) => ({ kind: 'WARNING', slug, name })));
    const result = await run('mutation($id: ID!, $content: String) { updateChapter(chapterId: $id, content: $content) { id } }', writer, { id: chapter.id, content: violent });
    expect(result.errors).toBeUndefined();
    expect(await ModerationCase.countDocuments()).toBe(0);
    const query = `{ getBookById(id: "${book.id}") { contentWarningSuggestions { slug } chapters { content } } }`;
    const own = (await run(query, writer)).data.getBookById;
    expect(own.contentWarningSuggestions.map(term => term.slug).sort()).toEqual(['agir-dil', 'siddet']);
    const other = (await run(query, readers[0])).data.getBookById;
    expect(other.contentWarningSuggestions).toEqual([]);
    expect(other.chapters[0].content).toContain('bıçakladı');
  });
  test('real personal data opens one case; autosave does not repeat it and the chapter stays public', async () => {
    const save = content => run('mutation($id: ID!, $content: String) { updateChapter(chapterId: $id, content: $content) { id } }', writer, { id: chapter.id, content });
    await save('<p>Numarası 10000000146 idi.</p>');
    await save('<p>Numarası 10000000146 idi. Biraz daha metin.</p>');
    const record = await ModerationCase.findOne();
    expect(await ModerationCase.countDocuments()).toBe(1);
    expect(record).toMatchObject({ targetType: 'CHAPTER', source: 'AUTO_PII', categories: ['PERSONAL_INFO'] });
    expect((await ModerationEvidence.findById(record._id)).snapshot).toContain('10000000146');
    await resolve(record, 'APPROVE', '');
    await save('<p>Numarası 10000000146 idi. Çok daha fazla metin.</p>');
    expect(await ModerationCase.countDocuments()).toBe(1);
    expect((await Chapter.findById(chapter.id)).isDeleted).toBe(false);
  });
  test('drafts are checked only when they are published', async () => {
    const draft = await Book.create({ title: 'Taslak', description: 'x', authorId: writer.id, status: 'DRAFT', digitalStatus: 'DRAFT', imageUrl: 'https://example.com/a.jpg' });
    await run('mutation($id: ID!, $content: String!) { createChapter(bookId: $id, title: "T", content: $content) { id } }', writer, { id: draft.id, content: '<p>TR330006100519786457841326</p>' });
    expect(await ModerationCase.countDocuments()).toBe(0);
    const published = await run(`mutation { updateBookStatus(bookId: "${draft.id}", status: "WRITING") { id } }`, writer);
    expect(published.errors).toBeUndefined();
    expect(await ModerationCase.countDocuments({ targetType: 'CHAPTER' })).toBe(1);
  });
  test('sexualisation of children is refused even in fiction', async () => {
    const result = await run('mutation($id: ID!, $content: String) { updateChapter(chapterId: $id, content: $content) { id } }', writer, { id: chapter.id, content: '<p>çocuk pornosu linki var</p>' });
    expect(code(result)).toBe('CONTENT_BLOCKED');
    expect((await Chapter.findById(chapter.id)).content).toBe('<p>Metin</p>');
  });
});

describe('reports', () => {
  let target;
  beforeEach(async () => { target = await Comment.create({ userId: writer.id, bookId: book.id, content: 'Tartışmalı yorum' }); });
  const isHeld = async () => (await Comment.findById(target.id)).moderationState === 'HELD';

  test('three different people hide a comment; one person counts once', async () => {
    expect((await report('COMMENT', target.id, readers[0])).data.reportContent.alreadyReported).toBe(false);
    for (let i = 0; i < 3; i += 1) expect((await report('COMMENT', target.id, readers[0])).data.reportContent.alreadyReported).toBe(true);
    await report('COMMENT', target.id, readers[1]);
    expect(await isHeld()).toBe(false);
    expect((await run('{ myModerationCases { total } }', writer)).data.myModerationCases.total).toBe(0);
    await report('COMMENT', target.id, readers[2]);
    expect(await isHeld()).toBe(true);
    expect(await ModerationCase.countDocuments()).toBe(1);
    expect(await ModerationCase.findOne()).toMatchObject({ reportCount: 3, decision: 'HOLD_FOR_REVIEW', source: 'USER_REPORT' });
    expect(await Notification.countDocuments({ userId: writer.id, type: 'MODERATION' })).toBe(1);
    expect((await run('{ myModerationCases { items { snapshot canAppeal } } }', writer)).data.myModerationCases.items).toEqual([{ snapshot: 'Tartışmalı yorum', canAppeal: false }]);
  });
  test('simultaneous reports end up in one case and all count', async () => {
    await Promise.all(readers.slice(0, 3).map(reader => report('COMMENT', target.id, reader)));
    expect(await ModerationCase.countDocuments()).toBe(1);
    expect(await ContentReport.countDocuments({ caseId: { $exists: true } })).toBe(3);
    expect(await isHeld()).toBe(true);
  });
  test('an approved comment is not hidden again by a single new report', async () => {
    for (const reader of readers.slice(0, 3)) await report('COMMENT', target.id, reader);
    await resolve(await ModerationCase.findOne(), 'APPROVE', '');
    expect(await isHeld()).toBe(false);
    await report('COMMENT', target.id, readers[3]);
    expect(await isHeld()).toBe(false);
    expect(await ModerationCase.countDocuments()).toBe(2);
  });
  test('guests cannot report, nobody reports their own text, and child safety comes first in the queue', async () => {
    expect(code(await report('COMMENT', target.id, null))).toBe('UNAUTHENTICATED');
    expect(code(await report('COMMENT', target.id, writer))).toBe('BAD_USER_INPUT');
    await report('COMMENT', target.id, readers[0], 'SPAM');
    await report('PROFILE', writer.id, readers[0], 'MINOR_SAFETY');
    const queue = await run('{ moderationQueue { openCount items { targetType priority reports { reporter reason } } } }', admin);
    expect(queue.data.moderationQueue.items.map(item => item.targetType)).toEqual(['PROFILE', 'COMMENT']);
    expect(queue.data.moderationQueue.items[1].reports).toEqual([{ reporter: 'one', reason: 'SPAM' }]);
    expect(code(await run('{ moderationQueue { total } }', readers[0]))).toBe('FORBIDDEN');
  });
  test('a message enters the queue only when someone in the conversation reports it', async () => {
    const conversation = await Conversation.create({ participants: [writer.id, readers[0].id] });
    const message = await Message.create({ conversationId: conversation.id, senderId: writer.id, content: 'Kaba bir mesaj' });
    await Message.create({ conversationId: conversation.id, senderId: writer.id, content: 'Başka mesaj' });
    expect(code(await report('MESSAGE', message.id, readers[1]))).toBe('NOT_FOUND');
    expect(await ModerationCase.countDocuments()).toBe(0);
    await report('MESSAGE', message.id, readers[0]);
    const queue = JSON.stringify(await run('{ moderationQueue { items { snapshot } } }', admin));
    expect(queue).toContain('Kaba bir mesaj');
    expect(queue).not.toContain('Başka mesaj');
    await resolve(await ModerationCase.findOne(), 'REMOVE');
    expect((await run(`{ getMessages(conversationId: "${conversation.id}") { content } }`, readers[0])).data.getMessages.map(item => item.content)).toEqual(['Başka mesaj']);
  });
  test('private texts cannot be probed through reports', async () => {
    const note = await ParagraphComment.create({ userId: writer.id, bookId: book.id, chapterId: chapter.id, paragraphIndex: 0, content: 'Özel', visibility: 'PRIVATE' });
    const quote = await Quote.create({ text: 'Özel', normalizedText: 'özel', userId: writer.id, bookId: book.id, visibility: 'PRIVATE' });
    expect(code(await report('PARAGRAPH_COMMENT', note.id, readers[0]))).toBe('NOT_FOUND');
    expect(code(await report('QUOTE', quote.id, readers[0]))).toBe('NOT_FOUND');
  });
  test('every other kind of target can be reported and removed through the audited path', async () => {
    const room = await Session.create({ title: 'Oda', type: 'OPEN', createdBy: writer.id });
    const quote = await Quote.create({ text: 'Alıntı', normalizedText: 'alıntı', userId: writer.id, bookId: book.id });
    const paragraph = await ParagraphComment.create({ userId: writer.id, bookId: book.id, chapterId: chapter.id, paragraphIndex: 0, content: 'Paragraf' });
    const entry = await SessionEntry.create({ sessionId: room.id, userId: writer.id, content: 'Yazı' });
    await User.updateOne({ _id: writer.id }, { bio: 'Kötü tanıtım' });
    for (const [type, record] of [['QUOTE', quote], ['PARAGRAPH_COMMENT', paragraph], ['SESSION_ENTRY', entry], ['SESSION', room], ['PROFILE', writer], ['CHAPTER', chapter], ['BOOK', book]]) {
      expect((await report(type, record.id, readers[0])).errors).toBeUndefined();
      const opened = await ModerationCase.findOne({ targetType: type });
      expect((await resolve(opened, 'REMOVE')).errors).toBeUndefined();
      expect(await AdminAudit.countDocuments({ recordId: String(record.id) })).toBe(1);
    }
    expect((await User.findById(writer.id)).bio).toBe('');
    expect((await Session.findById(room.id)).isActive).toBe(false);
    expect((await Book.findById(book.id)).isDeleted).toBe(true);
    const profileCase = await ModerationCase.findOne({ targetType: 'PROFILE' });
    await resolve(profileCase, 'RESTORE', 'Yanlış karar');
    expect((await User.findById(writer.id)).bio).toBe('Kötü tanıtım');
  });
});

describe('decisions and appeals', () => {
  let target, record;
  beforeEach(async () => {
    target = await Comment.create({ userId: writer.id, bookId: book.id, content: 'Tartışmalı yorum' });
    await Comment.create({ userId: readers[0].id, bookId: book.id, content: 'Yanıt', parentId: target.id });
    for (const reader of readers.slice(0, 3)) await report('COMMENT', target.id, reader);
    record = await ModerationCase.findOne();
  });

  test('removal needs a note, is audited, archives replies and tells the author why', async () => {
    expect(code(await resolve(record, 'REMOVE', ''))).toBe('BAD_USER_INPUT');
    expect(code(await resolve(record, 'REMOVE', 'Hakaret içeriyor', readers[0]))).toBe('FORBIDDEN');
    expect((await resolve(record, 'REMOVE', 'Hakaret içeriyor')).data.resolveModerationCase).toEqual({ state: 'RESOLVED', resolution: 'REMOVED', targetState: 'REMOVED' });
    expect(await Comment.countDocuments({ isDeleted: true })).toBe(2);
    expect(await AdminAudit.findOne()).toMatchObject({ resource: 'Comment', recordId: target.id, reason: 'Hakaret içeriyor' });
    const notice = await Notification.findOne({ userId: writer.id, title: 'İçeriğin kaldırıldı' });
    expect(notice.message).toContain('Hakaret içeriyor');
    expect(notice.meta.caseId).toBe(String(record._id));
    expect(code(await resolve(record, 'REMOVE', 'Hakaret içeriyor'))).toBe('CONFLICT');
  });
  test('restoring obeys the archive rules', async () => {
    await resolve(record, 'REMOVE');
    await Book.updateOne({ _id: book.id }, { isDeleted: true });
    const refused = await resolve(record, 'RESTORE', 'Yanlış karar');
    expect(refused.errors[0].message).toBe('Önce bağlı kitabı arşivden çıkarın.');
    await Book.updateOne({ _id: book.id }, { isDeleted: false });
    expect((await resolve(record, 'RESTORE', 'Yanlış karar')).data.resolveModerationCase.targetState).toBe('VISIBLE');
    expect(await Comment.countDocuments({ isDeleted: false })).toBe(2);
    expect(await AdminAudit.countDocuments()).toBe(2);
  });
  test('the author appeals once and a different administrator decides', async () => {
    expect(code(await appeal(record))).toBe('BAD_USER_INPUT');
    await resolve(record, 'REMOVE');
    expect(code(await appeal(record, readers[0]))).toBe('NOT_FOUND');
    expect((await appeal(record)).data.appealModeration).toEqual({ state: 'APPEALED', canAppeal: false });
    expect(code(await appeal(record))).toBe('BAD_USER_INPUT');
    expect(code(await decideAppeal(record, true, admin))).toBe('FORBIDDEN');
    expect((await decideAppeal(record, true, secondAdmin)).data.resolveModerationAppeal).toEqual({ state: 'APPEAL_RESOLVED', resolution: 'RESTORED', targetState: 'VISIBLE', appeal: { sameReviewer: false } });
    expect(await Notification.countDocuments({ userId: writer.id, title: 'İtirazın kabul edildi' })).toBe(1);
  });
  test('the only administrator may decide the appeal, and the case records it', async () => {
    await User.updateOne({ _id: secondAdmin.id }, { isOfficial: true });
    await resolve(record, 'REMOVE');
    await appeal(record);
    expect((await decideAppeal(record, false, admin)).data.resolveModerationAppeal).toMatchObject({ resolution: 'REMOVED', targetState: 'REMOVED', appeal: { sameReviewer: true } });
    expect(await AdminAudit.countDocuments({ action: 'MODERATION_APPEAL_REJECT' })).toBe(1);
  });
  test('an appeal is refused after fourteen days', async () => {
    await resolve(record, 'REMOVE');
    await ModerationCase.updateOne({ _id: record._id }, { resolvedAt: new Date(Date.now() - 15 * 86400000) });
    expect((await appeal(record)).errors[0].message).toContain('14 gün');
  });
  test('the author sees the decision but not who reported or decided', async () => {
    await resolve(record, 'REMOVE');
    const fields = schema.getType('MyModerationCase').getFields();
    for (const hidden of ['reports', 'reportCount', 'reviewer', 'source']) expect(fields[hidden]).toBeUndefined();
    const mine = await run('{ myModerationCases { items { targetType resolution resolutionNote canAppeal } } }', writer);
    expect(mine.data.myModerationCases.items).toEqual([{ targetType: 'COMMENT', resolution: 'REMOVED', resolutionNote: 'Topluluk kurallarına aykırı', canAppeal: true }]);
  });
  test('the copied text expires after 180 days while the case stays', async () => {
    const evidence = await ModerationEvidence.findById(record._id);
    expect(Math.round((evidence.expiresAt - Date.now()) / 86400000)).toBe(180);
    expect(ModerationEvidence.schema.indexes()).toContainEqual([{ expiresAt: 1 }, expect.objectContaining({ expireAfterSeconds: 0 })]);
    await ModerationEvidence.deleteMany();
    const queue = await run('{ moderationQueue { items { snapshot } } }', admin);
    expect(queue.data.moderationQueue.items).toEqual([{ snapshot: '' }]);
  });
  test('deleting an account erases its reports and the copies of its texts', async () => {
    await deleteAccountCompletely(readers[0].id);
    expect(await ContentReport.countDocuments({ reporterId: readers[0].id })).toBe(0);
    await deleteAccountCompletely(writer.id);
    expect(await ModerationEvidence.countDocuments()).toBe(0);
    expect((await ModerationCase.findById(record._id)).authorId).toBeUndefined();
  });
});
