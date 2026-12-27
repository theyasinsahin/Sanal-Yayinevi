import { jest } from '@jest/globals';
import mongoose from 'mongoose';
import { graphql } from 'graphql';
import schema from '../src/graphql/schema.js';
import { connect, clearDatabase, closeDatabase } from './db.js';
import AdminAudit from '../src/models/adminAudit.js';
import AiJob from '../src/models/aiJob.js';
import AiUsage from '../src/models/aiUsage.js';
import Book from '../src/models/book.js';
import Chapter from '../src/models/chapter.js';
import ClassificationTerm from '../src/models/classificationTerm.js';
import Comment from '../src/models/comment.js';
import Conversation from '../src/models/conversation.js';
import Message from '../src/models/message.js';
import ModerationCase from '../src/models/moderationCase.js';
import ModerationEvidence from '../src/models/moderationEvidence.js';
import ModerationScan from '../src/models/moderationScan.js';
import Notification from '../src/models/notification.js';
import Session from '../src/models/session.js';
import User from '../src/models/user.js';
import { AiError } from '../src/services/ai/errors.js';
import { runDueAiJobs } from '../src/services/ai/jobs.js';
import { fakeCalls, setFakeResponse } from '../src/services/ai/providers/fake.js';
import { splitText } from '../src/services/moderation/findings.js';
import '../src/services/moderation/classifier.js';
import { deleteAccountCompletely } from '../src/services/userService.js';

jest.setTimeout(60000);
let writer, admin, reader, other, book, chapter;
const finding = (category, severity = 'HIGH', confidence = 0.9, spans = []) => ({ category, severity, confidence, spans });
const clean = request => (request.schema.properties.items ? { items: [] } : { categories: [], suggestedContentWarnings: [], rationale: '' });
const sent = (call = fakeCalls.at(-1)) => JSON.parse(call.content.replace(/^<veri>\n|\n<\/veri>$/gu, ''));
/** Answers short texts by their content: { 'part of the text': [findings] }. */
const flag = rules => setFakeResponse(request => (request.schema.properties.items
  ? { items: sent({ content: request.content }).texts.flatMap(({ no, text }) => Object.entries(rules).filter(([part]) => text.includes(part)).map(([, categories]) => ({ no, categories, rationale: 'Gerekçe' }))) }
  : clean(request)));
const chapterAnswer = (values = {}) => setFakeResponse(request => ({ ...clean(request), ...values }));

beforeAll(connect);
afterAll(closeDatabase);
beforeEach(async () => {
  process.env.AI_MODERATION_ENABLED = 'true';
  setFakeResponse(clean);
  [writer, admin, reader, other] = await User.create(['writer', 'admin', 'reader', 'other'].map(username => ({ username, fullName: `${username} kisi`, email: `${username}@test.com`, password: 'hash', role: username === 'admin' ? 'ADMIN' : 'USER' })));
  book = await Book.create({ title: 'Kitap', description: 'Bir roman', authorId: writer.id, status: 'WRITING', digitalStatus: 'PUBLISHED', imageUrl: 'https://example.com/a.jpg' });
  chapter = await Chapter.create({ title: 'Bir', bookId: book.id, authorId: writer.id, content: '<p>Metin</p>' });
  await ClassificationTerm.create([['siddet', 'Şiddet'], ['bagimlilik', 'Bağımlılık']].map(([slug, name], sortOrder) => ({ kind: 'WARNING', slug, name, sortOrder })));
});
afterEach(async () => { delete process.env.AI_MODERATION_ENABLED; await clearDatabase(); });

const run = async (source, user, variables = {}) => graphql({ schema, source, variableValues: variables, contextValue: { user: user && await User.findById(user.id), User, Book, Chapter, Comment } });
const code = result => result.errors?.[0].extensions.code;
const ok = result => { expect(result.errors).toBeUndefined(); return result.data; };
const comment = async (content, user = reader) => ok(await run('mutation($bookId: ID!, $content: String!) { createComment(bookId: $bookId, content: $content) { id underReview } }', user, { bookId: book.id, content })).createComment;
const edit = async (values, user = writer) => run('mutation($id: ID!, $content: String, $isHidden: Boolean) { updateChapter(chapterId: $id, content: $content, isHidden: $isHidden) { id isHidden } }', user, { id: chapter.id, ...values });
const resolve = (record, action, note = '') => run('mutation($id: ID!, $action: ModerationAction!, $note: String) { resolveModerationCase(id: $id, action: $action, note: $note) { resolution targetState } }', admin, { id: String(record._id), action, note });
const past = new Date(0);
/** Lets the waiting time pass and runs the queue. */
const scan = async () => {
  await ModerationScan.updateMany({ batchId: { $exists: false } }, { $set: { dueAt: past } });
  await runDueAiJobs();
  await AiJob.updateMany({ state: 'PENDING' }, { $set: { runAfter: past } });
  await runDueAiJobs();
};

describe('writing is never held up', () => {
  test('nothing is noted or sent while the feature is off', async () => {
    delete process.env.AI_MODERATION_ENABLED;
    await comment('Güzel kitap');
    ok(await edit({ content: '<p>Yeni metin</p>' }));
    await scan();
    expect([await ModerationScan.countDocuments(), await AiJob.countDocuments(), fakeCalls.length]).toEqual([0, 0, 0]);
  });
  test('texts are saved and visible while the provider fails, and are checked once it answers', async () => {
    setFakeResponse(() => { throw new AiError('UNAVAILABLE', 'retry'); });
    const saved = await comment('Sen aptalsın');
    ok(await edit({ content: '<p>Yeni metin</p>' }));
    expect(fakeCalls).toHaveLength(0);
    await scan();
    expect(saved.underReview).toBe(false);
    expect((await Comment.findById(saved.id)).moderationState).toBe('VISIBLE');
    expect(await AiJob.countDocuments({ state: 'PENDING', lastError: 'UNAVAILABLE' })).toBe(2);
    flag({ aptal: [finding('PROFANITY')] });
    await scan();
    expect(await AiJob.countDocuments({ state: 'DONE' })).toBe(2);
    expect((await Comment.findById(saved.id)).moderationState).toBe('HELD');
  });
  test('a queue that cannot be written to does not stop a comment', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {}), broken = jest.spyOn(ModerationScan, 'updateOne').mockRejectedValue(new Error('down'));
    try { expect((await comment('Güzel kitap')).id).toBeTruthy(); }
    finally { broken.mockRestore(); log.mockRestore(); }
  });
});

describe('short texts', () => {
  test('several comments share one request, which carries no names or ids and masks mentions', async () => {
    const saved = [await comment('Birinci yorum'), await comment('@writer ikinci yorum', other), await comment('Üçüncü yorum')];
    await scan();
    expect(fakeCalls).toHaveLength(1);
    expect(sent().texts).toEqual([{ no: 1, kind: 'COMMENT', text: 'Birinci yorum' }, { no: 2, kind: 'COMMENT', text: '@kullanıcı ikinci yorum' }, { no: 3, kind: 'COMMENT', text: 'Üçüncü yorum' }]);
    for (const secret of [...saved.map(item => item.id), reader.id, book.id, 'reader', 'other@test.com']) expect(fakeCalls[0].content).not.toContain(secret);
    expect([await ModerationScan.countDocuments(), await ModerationCase.countDocuments()]).toEqual([0, 0]);
    await scan();
    expect(fakeCalls).toHaveLength(1);
  });
  test('younger texts join a request that is due, but nothing is sent before the wait is over', async () => {
    await comment('Bir');
    expect(await runDueAiJobs()).toBe(0);
    expect(await AiJob.countDocuments()).toBe(0);
  });
  test('a serious finding hides the text, tells its author and shows the reason to administrators only', async () => {
    const bad = await comment('Bunlar insan değil, hepsi gitsin'), good = await comment('Güzel kitap', other);
    flag({ 'insan değil': [finding('HATE', 'HIGH', 0.9, ['insan değil', 'metinde olmayan'])] });
    await scan();
    expect((await Comment.findById(good.id)).moderationState).toBe('VISIBLE');
    const record = await ModerationCase.findOne();
    expect(record).toMatchObject({ targetType: 'COMMENT', source: 'AUTO_LLM', categories: ['HATE'], decision: 'HOLD_FOR_REVIEW', state: 'OPEN', priority: 2 });
    expect(await Notification.countDocuments({ userId: reader.id, type: 'MODERATION' })).toBe(1);
    const visible = async user => ok(await run(`{ getCommentsByBookId(bookId: "${book.id}") { id } }`, user)).getCommentsByBookId.map(item => item.id).sort();
    expect(await visible(other)).toEqual([good.id]);
    expect(await visible(reader)).toEqual([bad.id, good.id].sort());
    const queue = ok(await run('{ moderationQueue { items { source assessment { rationale findings { category severity confidence spans } } } } }', admin)).moderationQueue.items;
    expect(queue).toEqual([{ source: 'AUTO_LLM', assessment: { rationale: 'Gerekçe', findings: [{ category: 'HATE', severity: 'HIGH', confidence: 0.9, spans: ['insan değil'] }] } }]);
    expect(ok(await resolve(record, 'APPROVE')).resolveModerationCase).toEqual({ resolution: 'APPROVED', targetState: 'VISIBLE' });
    expect(await visible(other)).toEqual([bad.id, good.id].sort());
  });
  test.each([
    ['LOW', 0.99, 0, 'VISIBLE'], ['HIGH', 0.3, 0, 'VISIBLE'], ['MEDIUM', 0.9, 1, 'VISIBLE'], ['HIGH', 0.5, 1, 'VISIBLE'], ['HIGH', 0.7, 1, 'HELD'], ['CRITICAL', 0.9, 1, 'HELD'],
  ])('%s with confidence %s opens %s case and leaves the text %s', async (severity, confidence, cases, state) => {
    const { id } = await comment('Bir metin');
    flag({ metin: [finding('SPAM', severity, confidence)] });
    await scan();
    expect(await ModerationCase.countDocuments()).toBe(cases);
    expect((await Comment.findById(id)).moderationState).toBe(state);
    expect(await Notification.countDocuments({ userId: reader.id, type: 'MODERATION' })).toBe(state === 'HELD' ? 1 : 0);
    if (severity === 'CRITICAL') expect((await ModerationCase.findOne()).priority).toBe(3);
  });
  test('the current text decides: deleted, edited and already held texts are not acted on', async () => {
    const gone = await comment('Silinecek metin'), changed = await comment('Eski metin');
    ok(await run(`mutation { deleteComment(id: "${gone.id}") { code } }`, reader));
    await comment('seni öldüreceğim');
    setFakeResponse(async request => {
      await Comment.updateOne({ _id: changed.id }, { $set: { content: 'Yeni metin' } });
      return { items: sent(request).texts.map(({ no }) => ({ no, categories: [finding('HATE')], rationale: '' })) };
    });
    await scan();
    expect(sent().texts.map(item => item.text)).toEqual(['Eski metin']);
    expect(await ModerationCase.countDocuments({ source: 'AUTO_LLM' })).toBe(0);
  });
  test('private comments, private rooms, messages, profiles and drafts are never sent', async () => {
    ok(await run(`mutation { addParagraphComment(bookId: "${book.id}", chapterId: "${chapter.id}", paragraphIndex: 0, content: "Özel notum", visibility: PRIVATE) { id } }`, reader));
    const room = await Session.create({ title: 'Oda', type: 'FOLLOWERS_ONLY', createdBy: reader.id });
    ok(await run(`mutation { addSessionEntry(sessionId: "${room.id}", content: "Oda yazısı") { id } }`, reader));
    ok(await run('mutation { updateProfile(bio: "Biyografi metni") { __typename } }', reader));
    const talk = await Conversation.create({ participants: [reader.id, other.id] });
    await Message.create({ conversationId: talk.id, senderId: reader.id, content: 'Özel mesaj' });
    await Book.updateOne({ _id: book.id }, { $set: { digitalStatus: 'DRAFT', status: 'DRAFT' } });
    ok(await run('mutation($id: ID!) { updateBook(bookId: $id, description: "Taslak açıklaması") { id } }', writer, { id: book.id }));
    ok(await edit({ content: '<p>Taslak metin</p>' }));
    await scan();
    expect(fakeCalls).toHaveLength(0);
  });
  test('a book is checked when it is first published, and an open room text is checked too', async () => {
    await Book.updateOne({ _id: book.id }, { $set: { digitalStatus: 'DRAFT', status: 'DRAFT' } });
    ok(await run('mutation($id: ID!) { updateBookStatus(bookId: $id, status: "PUBLISHED") { id } }', writer, { id: book.id }));
    const room = await Session.create({ title: 'Oda', type: 'OPEN', createdBy: writer.id });
    ok(await run(`mutation { addSessionEntry(sessionId: "${room.id}", content: "Oda yazısı") { id } }`, reader));
    await scan();
    const texts = fakeCalls.map(call => sent(call)).flatMap(data => data.texts?.map(item => item.kind) || 'CHAPTER').sort();
    expect(texts).toEqual(['BOOK', 'CHAPTER', 'SESSION_ENTRY']);
  });
  test('a declined group is halved, so one text cannot keep the others from being checked', async () => {
    const texts = ['iyi bir', 'iyi iki', 'reddedilen', 'aptal dört'];
    for (const text of texts) await comment(text);
    setFakeResponse(request => {
      const { texts: list } = sent(request);
      if (list.some(item => item.text === 'reddedilen')) return { text: '', finished: true, refused: true };
      return { items: list.filter(item => item.text.includes('aptal')).map(({ no }) => ({ no, categories: [finding('PROFANITY')], rationale: '' })) };
    });
    await scan();
    const records = await ModerationCase.find().sort({ decision: 1 });
    expect(records.map(item => [item.categories[0], item.decision])).toEqual([['OTHER', 'ALLOW'], ['PROFANITY', 'HOLD_FOR_REVIEW']]);
    expect((await ModerationEvidence.findById(records[0]._id)).snapshot).toBe('reddedilen');
  });
  test('an interrupted job finishes from what is stored, without a second request or a second case', async () => {
    const { id } = await comment('Kötü metin');
    flag({ Kötü: [finding('HATE')] });
    const broken = jest.spyOn(Notification, 'create').mockRejectedValueOnce(new Error('down')), log = jest.spyOn(console, 'error').mockImplementation(() => {});
    await scan();
    broken.mockRestore(); log.mockRestore();
    expect(await AiJob.countDocuments({ state: 'PENDING' })).toBe(1);
    await scan();
    expect(await AiJob.countDocuments({ state: 'DONE' })).toBe(1);
    expect([fakeCalls.length, await AiUsage.countDocuments(), await ModerationCase.countDocuments(), await ModerationScan.countDocuments()]).toEqual([1, 1, 1, 0]);
    expect((await Comment.findById(id)).moderationState).toBe('HELD');
  });
  test('an answer outside the schema is tried once more, then the job fails and the text stays visible', async () => {
    const { id } = await comment('Bir metin');
    setFakeResponse(() => ({ items: [{ no: 1, categories: [finding('OLMAYAN')], rationale: '' }] }));
    await scan();
    expect(fakeCalls).toHaveLength(2);
    expect((await AiJob.findOne()).toObject()).toMatchObject({ state: 'FAILED', lastError: 'INVALID_ANSWER' });
    expect((await Comment.findById(id)).moderationState).toBe('VISIBLE');
  });
  test('waiting texts of a deleted account are forgotten', async () => {
    await comment('Bir metin');
    await deleteAccountCompletely(reader.id);
    expect(await ModerationScan.countDocuments()).toBe(0);
  });
  test('a batch of twenty comments costs less than the target per comment', async () => {
    for (let index = 0; index < 20; index++) await comment(`${index}. yorum: karakterleri çok sevdim, ortadaki dönüş beni gerçekten şaşırttı ve sonunu merakla bekledim.`);
    await scan();
    const [{ total }] = await AiUsage.aggregate([{ $group: { _id: null, total: { $sum: '$costUsd' } } }]);
    expect(fakeCalls).toHaveLength(1);
    expect(total / 20).toBeLessThan(0.0001);
  });
});

describe('chapters', () => {
  const suggestions = user => run('query($id: ID!) { chapterWarningSuggestions(bookId: $id) { warning { id slug } chapters { chapterId title reason } } }', user, { id: book.id });
  const respond = (warning, accept, user = writer) => run('mutation($book: ID!, $warning: ID!, $accept: Boolean!) { respondChapterWarningSuggestion(bookId: $book, warningId: $warning, accept: $accept) { contentWarnings { slug } } }', user, { book: book.id, warning, accept });

  test('autosaves lead to one request, and unchanged text is never paid for twice', async () => {
    for (const text of ['Bir', 'Bir iki', 'Bir iki üç']) ok(await edit({ content: `<p>${text}</p>` }));
    expect((await ModerationScan.findOne({ targetType: 'CHAPTER' })).dueAt.getTime()).toBeGreaterThan(Date.now() + 9 * 60000);
    await runDueAiJobs();
    expect(fakeCalls).toHaveLength(0);
    await scan();
    expect(sent()).toEqual({ chapter: 'Bir \nBir iki üç' });
    ok(await run('mutation($id: ID!) { updateBookStatus(bookId: $id, status: "COMPLETED") { id } }', writer, { id: book.id }));
    await scan();
    expect(fakeCalls).toHaveLength(1);
  });
  test('violent fiction stays public; the author can accept or decline the suggested warnings', async () => {
    ok(await edit({ content: '<p>Savaş sahnesi</p>' }));
    chapterAnswer({ suggestedContentWarnings: [{ warning: 'siddet', reason: 'Ayrıntılı savaş sahneleri var.' }, { warning: 'bagimlilik', reason: 'Bağımlılık anlatılıyor.' }, { warning: 'agir-dil', reason: 'Kapalı terim.' }] });
    await scan();
    expect(await ModerationCase.countDocuments()).toBe(0);
    expect((await Chapter.findById(chapter.id)).isHidden).toBe(false);
    const list = ok(await suggestions(writer)).chapterWarningSuggestions;
    expect(list.map(item => [item.warning.slug, item.chapters])).toEqual([['siddet', [{ chapterId: chapter.id, title: 'Bir', reason: 'Ayrıntılı savaş sahneleri var.' }]], ['bagimlilik', [{ chapterId: chapter.id, title: 'Bir', reason: 'Bağımlılık anlatılıyor.' }]]]);
    expect(code(await suggestions(reader))).toBe('FORBIDDEN');
    expect(code(await suggestions(null))).toBe('UNAUTHENTICATED');
    expect(code(await respond(list[0].warning.id, true, reader))).toBe('FORBIDDEN');
    expect(ok(await respond(list[0].warning.id, true)).respondChapterWarningSuggestion.contentWarnings).toEqual([{ slug: 'siddet' }]);
    expect(ok(await respond(list[1].warning.id, false)).respondChapterWarningSuggestion.contentWarnings).toEqual([{ slug: 'siddet' }]);
    expect(ok(await suggestions(writer)).chapterWarningSuggestions).toEqual([]);
    expect(code(await respond(list[1].warning.id, true))).toBe('CONFLICT');
    // A declined warning is not suggested again after the next check.
    ok(await edit({ content: '<p>Savaş sahnesi uzadı</p>' }));
    await scan();
    expect(fakeCalls).toHaveLength(2);
    expect(ok(await suggestions(writer)).chapterWarningSuggestions).toEqual([]);
  });
  test('a real threat goes to an administrator while the chapter stays public', async () => {
    ok(await edit({ content: '<p>Uzun metin. Komşum Ali seni bulacağım. Devamı.</p>' }));
    chapterAnswer({ categories: [finding('THREAT', 'CRITICAL', 0.95, ['seni bulacağım'])], rationale: 'Gerçek kişiye tehdit.' });
    await scan();
    const record = await ModerationCase.findOne();
    expect(record).toMatchObject({ targetType: 'CHAPTER', source: 'AUTO_LLM', decision: 'ALLOW', priority: 3 });
    expect((await ModerationEvidence.findById(record._id)).snapshot).toContain('Komşum Ali seni bulacağım');
    expect((await Chapter.findById(chapter.id)).isHidden).toBe(false);
    ok(await resolve(record, 'APPROVE'));
    ok(await edit({ content: '<p>Uzun metin. Komşum Ali seni bulacağım. Bambaşka bir devam.</p>' }));
    await scan();
    expect(await ModerationCase.countDocuments()).toBe(1);
  });
  test('sexual content about children hides the chapter until an administrator decides', async () => {
    ok(await edit({ content: '<p>Sakıncalı metin</p>' }));
    chapterAnswer({ categories: [finding('MINOR_SAFETY', 'CRITICAL', 0.6)], rationale: 'Çocuk güvenliği.' });
    await scan();
    const record = await ModerationCase.findOne();
    expect(record).toMatchObject({ decision: 'HOLD_FOR_REVIEW', priority: 3 });
    expect(await Notification.countDocuments({ userId: writer.id, type: 'MODERATION' })).toBe(1);
    const status = async user => ok(await run(`{ getChapterById(id: "${chapter.id}") { accessStatus content } }`, user)).getChapterById;
    expect(await status(reader)).toEqual({ accessStatus: 'HIDDEN', content: '' });
    expect((await status(writer)).accessStatus).toBe('READABLE');
    expect(code(await edit({ isHidden: false }))).toBe('CONTENT_UNDER_REVIEW');
    ok(await edit({ content: '<p>Düzeltilmiş metin</p>' }));
    expect((await Chapter.findById(chapter.id)).isHidden).toBe(true);
    expect(ok(await run('{ moderationQueue { items { targetState } } }', admin)).moderationQueue.items).toEqual([{ targetState: 'HELD' }]);
    expect(ok(await resolve(record, 'APPROVE')).resolveModerationCase.targetState).toBe('VISIBLE');
    expect((await status(reader)).accessStatus).toBe('READABLE');
    expect(await AdminAudit.countDocuments({ resource: 'Chapter', action: 'MODERATION_APPROVE' })).toBe(1);
  });
  test('a removed chapter that was held is open to readers again after it is restored', async () => {
    ok(await edit({ content: '<p>Sakıncalı metin</p>' }));
    chapterAnswer({ categories: [finding('MINOR_SAFETY')] });
    await scan();
    const record = await ModerationCase.findOne();
    ok(await resolve(record, 'REMOVE', 'Topluluk kurallarına aykırı'));
    expect((await Chapter.findById(chapter.id)).isDeleted).toBe(true);
    ok(await resolve(record, 'RESTORE', 'Yanlış karardı'));
    expect((await Chapter.findById(chapter.id)).toObject()).toMatchObject({ isDeleted: false, isHidden: false, heldByReview: false });
  });
  test('text that changes while the answer is on its way is not judged by the old answer', async () => {
    ok(await edit({ content: '<p>Eski</p>' }));
    setFakeResponse(async request => {
      if (fakeCalls.length === 1) await edit({ content: '<p>Yeni</p>' });
      return { ...clean(request), categories: fakeCalls.length === 1 ? [finding('HATE')] : [] };
    });
    await ModerationScan.updateMany({}, { $set: { dueAt: past } });
    await runDueAiJobs();
    expect(await ModerationCase.countDocuments()).toBe(0);
    expect(await ModerationScan.countDocuments({ targetType: 'CHAPTER' })).toBe(1);
    await scan();
    expect(sent()).toEqual({ chapter: 'Bir \nYeni' });
  });
  test('a long chapter is read in parts and the findings are put together', async () => {
    ok(await edit({ content: `<p>${'kelime '.repeat(12000)}</p>` }));
    setFakeResponse(request => ({ ...clean(request), suggestedContentWarnings: [{ warning: fakeCalls.length === 1 ? 'siddet' : 'bagimlilik', reason: 'Neden' }] }));
    await scan();
    expect(fakeCalls).toHaveLength(2);
    expect((await Chapter.findById(chapter.id)).aiWarnings.map(item => item.slug)).toEqual(['siddet', 'bagimlilik']);
  });
  test('splitting loses nothing and keeps words and emoji whole', () => {
    const text = `${'bir iki üç '.repeat(50)}${'😀'.repeat(100)}`, parts = splitText(text, 41);
    expect(parts.join('')).toBe(text);
    expect(parts.every(part => part.length <= 41 && part.isWellFormed())).toBe(true);
    expect(splitText('', 10)).toEqual([]);
  });
});

test('an administrator approved text is not sent to review again by the classifier', async () => {
  const { id } = await comment('Tartışmalı metin');
  flag({ Tartışmalı: [finding('HATE')] });
  await scan();
  ok(await resolve(await ModerationCase.findOne(), 'APPROVE'));
  await ModerationScan.create({ targetType: 'COMMENT', targetId: new mongoose.Types.ObjectId(id), authorId: reader.id, dueAt: past });
  await scan();
  expect(await ModerationCase.countDocuments()).toBe(1);
  expect((await Comment.findById(id)).moderationState).toBe('VISIBLE');
});
