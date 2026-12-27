import { jest } from '@jest/globals';
import mongoose from 'mongoose';
import { graphql } from 'graphql';
import schema from '../src/graphql/schema.js';
import { connect, clearDatabase, closeDatabase } from './db.js';
import AiJob from '../src/models/aiJob.js';
import AiUsage from '../src/models/aiUsage.js';
import Book from '../src/models/book.js';
import Chapter from '../src/models/chapter.js';
import ClassificationTerm from '../src/models/classificationTerm.js';
import Genre from '../src/models/genre.js';
import ManuscriptEditorScore from '../src/models/manuscriptEditorScore.js';
import ManuscriptReview, { RUBRIC } from '../src/models/manuscriptReview.js';
import ManuscriptReviewConsent from '../src/models/manuscriptReviewConsent.js';
import Notification from '../src/models/notification.js';
import User from '../src/models/user.js';
import { evaluateManuscriptReviews, spearman } from '../src/scripts/evaluateManuscriptReviews.js';
import { runDueAiJobs } from '../src/services/ai/jobs.js';
import { fakeCalls, setFakeResponse } from '../src/services/ai/providers/fake.js';
import { rankByText } from '../src/services/manuscript/comparableTitles.js';
import { CONSENT_VERSION } from '../src/services/manuscript/consentText.js';
import { manuscriptMetrics } from '../src/services/manuscript/metrics.js';
import { reviewCost } from '../src/services/manuscript/reviewJob.js';
import { manuscriptParts } from '../src/services/manuscript/text.js';
import { deleteAccountCompletely } from '../src/services/userService.js';
import Subscription from '../src/models/subscription.js';
import { onSale, subscription } from './subscriptionFixtures.js';

jest.setTimeout(60000);
let writer, admin, publisher, other, book, genres, warnings;
const isNotes = request => Boolean(request.schema.properties.chapters);
const sent = call => JSON.parse(call.content.replace(/^<veri>\n|\n<\/veri>$/gu, ''));
const notes = request => ({ chapters: sent(request).parts.map(({ chapter }) => ({ chapter, events: `Olay ${chapter}`, characters: 'Ayşe, 30 yaşında', time: '', tone: 'Birinci kişi' })) });
const rubric = (value = 3) => Object.fromEntries(RUBRIC.map(key => [key, { score: value, reason: 'Gerekçe.' }]));
const report = (values = {}) => ({ summary: 'Bir fener bekçisinin öyküsü.', genres: [2, 1, 99], audience: 1, contentWarnings: [1, 50], consistencyIssues: [{ type: 'CHARACTER', chapters: [2, 1, 2, 70], note: 'Ayşe önce 30, sonra 40 yaşında.' }], strengths: ['Atmosfer'], risks: ['Yavaş başlangıç'], rubric: rubric(), ...values });
const answers = (values = {}) => setFakeResponse(request => (isNotes(request) ? notes(request) : report(values)));

beforeAll(connect);
afterAll(closeDatabase);
beforeEach(async () => {
  process.env.AI_MANUSCRIPT_REVIEW_ENABLED = 'true';
  answers();
  [writer, admin, publisher, other] = await User.create(['writer', 'admin', 'publisher', 'other'].map(username => ({ username, fullName: `${username} Kişi`, email: `${username}@test.com`, password: 'hash', role: { admin: 'ADMIN', publisher: 'PUBLISHER' }[username] || 'USER' })));
  book = await Book.create({ title: 'Deniz Feneri', description: 'Roman', authorId: writer.id, status: 'WRITING', digitalStatus: 'PUBLISHED', imageUrl: 'https://example.com/a.jpg' });
  await Chapter.create(['Bir', 'İki'].map((title, index) => ({ title, bookId: book.id, authorId: writer.id, createdAt: new Date(2026, 0, index + 1), content: `<p>${title} bölümünde rüzgâr esti.</p><p>— Kapıyı aç, dedi @writer 0532 123 45 67.</p>` })));
  genres = await Genre.create(['Polisiye', 'Fantastik'].map((name, sortOrder) => ({ name, slug: name.toLowerCase(), sortOrder })));
  [warnings] = await Promise.all([ClassificationTerm.create([{ kind: 'WARNING', slug: 'siddet', name: 'Şiddet' }]), ClassificationTerm.create([{ kind: 'AUDIENCE', slug: 'yetiskin', name: 'Yetişkin' }])]);
});
afterEach(async () => { delete process.env.AI_MANUSCRIPT_REVIEW_ENABLED; delete process.env.MANUSCRIPT_REVIEW_MAX_USD; delete process.env.MANUSCRIPT_REVIEWS_PER_MONTH; await clearDatabase(); });

const run = async (source, user, variables = {}) => graphql({ schema, source, variableValues: variables, contextValue: { user: user && await User.findById(user.id) } });
const ok = result => { expect(result.errors).toBeUndefined(); return Object.values(result.data)[0]; };
const code = result => result.errors?.[0].extensions.code;
const FIELDS = `id state failure canRetry source outdated estimatedUsd costUsd sharedWithPublishers metrics { words chapters } myEditorScore { scores { key score } note }
  report { summary genreSuggestions { id name } audienceSuggestion { name } contentWarningSuggestions { id } consistencyIssues { type chapterRefs note } strengths risks rubric { key score reason } comparableTitles { bookId title author reason } }`;
const view = (user = writer) => run(`query($id: ID!) { manuscriptReview(bookId: $id) { ${FIELDS} } }`, user, { id: book.id });
const estimate = (user = writer) => run('query($id: ID!) { manuscriptReviewEstimate(bookId: $id) { enabled source estimatedUsd limitUsd withinLimit alreadyReviewed metrics { words estimatedPages } consent { version text accepted } } }', user, { id: book.id });
const consent = (accept = true, version = CONSENT_VERSION, user = writer) => run('mutation($accept: Boolean!, $version: String) { setManuscriptReviewConsent(accept: $accept, version: $version) { accepted } }', user, { accept, version });
const request = (user = writer) => run(`mutation($id: ID!) { requestManuscriptReview(bookId: $id) { ${FIELDS} } }`, user, { id: book.id });
const share = (shared, user = writer) => run('mutation($id: ID!, $shared: Boolean!) { setManuscriptReviewSharing(bookId: $id, shared: $shared) { sharedWithPublishers } }', user, { id: book.id, shared });
const forPublisher = (user = publisher) => run('query($id: ID!) { publisherManuscriptReview(bookId: $id) { title summary genres audience contentWarnings rubric { key score } } }', user, { id: book.id });
const work = async () => { await AiJob.updateMany({ state: { $in: ['PENDING', 'BUDGET_PAUSED'] } }, { $set: { runAfter: new Date(0) } }); await runDueAiJobs(); };
const reviewed = async () => { ok(await consent()); ok(await request()); await work(); return ok(await view()); };

describe('consent', () => {
  test('without consent nothing is queued or sent', async () => {
    expect(code(await request())).toBe('CONSENT_REQUIRED');
    expect(code(await consent(true, 'eski'))).toBe('CONFLICT');
    expect(code(await request())).toBe('CONSENT_REQUIRED');
    await work();
    expect(fakeCalls).toHaveLength(0);
    expect(await AiJob.countDocuments()).toBe(0);
  });

  test('a revoked consent stops a waiting review, and agreeing again keeps the history', async () => {
    ok(await consent()); ok(await consent());
    ok(await request());
    ok(await consent(false));
    await work();
    expect(fakeCalls).toHaveLength(0);
    expect(ok(await view())).toMatchObject({ state: 'FAILED', failure: expect.stringContaining('Onayını geri çektiğin'), canRetry: true });
    expect(code(await request())).toBe('CONSENT_REQUIRED');
    ok(await consent());
    expect(await ManuscriptReviewConsent.countDocuments()).toBe(2);
    expect(await ManuscriptReviewConsent.countDocuments({ revokedAt: null })).toBe(1);
  });

  test('revoking in the middle of a review stops it before the next request', async () => {
    ok(await consent()); ok(await request());
    setFakeResponse(async item => { await ManuscriptReviewConsent.updateMany({}, { revokedAt: new Date() }); return notes(item); });
    await work();
    expect(fakeCalls).toHaveLength(1);
    expect(ok(await view()).state).toBe('FAILED');
  });
});

describe('report', () => {
  test('holds only ids that exist, and the request names nobody', async () => {
    const printed = await Book.create({ title: 'Fenerin Sırrı', description: 'Bir fener bekçisinin gizemi', kind: 'PRINTED', publicationStatus: 'APPROVED', printedAuthor: 'Ada Yılmaz', genreIds: [genres[1]._id] });
    await Book.create({ title: 'Fener Bekçisi', description: 'fener bekçisi', kind: 'PRINTED', publicationStatus: 'PENDING' });
    const result = await reviewed();
    expect(result).toMatchObject({ state: 'DONE', source: 'CHAPTERS', outdated: false, costUsd: null, metrics: { chapters: 2 }, myEditorScore: null });
    expect(result.report).toMatchObject({ genreSuggestions: [{ id: genres[1].id, name: 'Fantastik' }, { id: genres[0].id, name: 'Polisiye' }], audienceSuggestion: { name: 'Yetişkin' }, contentWarningSuggestions: [{ id: warnings[0].id }],
      consistencyIssues: [{ type: 'CHARACTER', chapterRefs: [1, 2] }], comparableTitles: [{ bookId: printed.id, title: 'Fenerin Sırrı', author: 'Ada Yılmaz', reason: 'Ortak tür: Fantastik' }] });
    expect(fakeCalls).toHaveLength(2);
    const everything = fakeCalls.map(call => call.content).join();
    expect(everything).toContain('rüzgâr esti');
    for (const secret of ['@writer', '0532', writer.id, writer.fullName, writer.email]) expect(everything).not.toContain(secret);
    expect(await Notification.countDocuments({ userId: writer.id, type: 'MANUSCRIPT_REVIEW' })).toBe(1);
    // The administrator sees the same report and its real cost.
    expect(ok(await view(admin)).costUsd).toBeGreaterThan(0);
  });

  test('a long summary is cut to 300 words', async () => {
    answers({ summary: 'söz '.repeat(400) });
    expect((await reviewed()).report.summary.split(' ')).toHaveLength(300);
  });

  test('the same text is never paid for twice', async () => {
    const first = await reviewed(), used = await AiUsage.countDocuments();
    expect(ok(await estimate()).alreadyReviewed).toBe(true);
    expect(ok(await request()).id).toBe(first.id);
    await work();
    expect(await AiUsage.countDocuments()).toBe(used);
    await Chapter.updateOne({ title: 'Bir' }, { content: '<p>Yeni metin.</p>' });
    expect(ok(await view())).toMatchObject({ state: 'DONE', outdated: true });
    expect(ok(await request()).id).not.toBe(first.id);
  });

  test('an answer that does not fit is asked for once more, then the review fails; a new start keeps the notes', async () => {
    ok(await consent()); ok(await request());
    setFakeResponse(item => (isNotes(item) ? notes(item) : report({ rubric: rubric(6) })));
    await work();
    expect(fakeCalls).toHaveLength(3);
    expect(ok(await view())).toMatchObject({ state: 'FAILED', canRetry: true, report: null });
    answers();
    expect(ok(await request()).state).toBe('PENDING');
    await work();
    expect(fakeCalls).toHaveLength(1);
    expect(ok(await view()).state).toBe('DONE');
  });

  test('a review that keeps failing cannot be started for ever', async () => {
    ok(await consent());
    setFakeResponse(() => ({ text: '', finished: true, refused: true }));
    for (let round = 0; round < 3; round++) { ok(await request()); await work(); }
    expect(ok(await view())).toMatchObject({ state: 'FAILED', canRetry: false, failure: expect.stringContaining('reddetti') });
    expect(code(await request())).toBe('CONFLICT');
  });

  test('text written after the request is not sent', async () => {
    ok(await consent()); ok(await request());
    await Chapter.updateOne({ title: 'Bir' }, { content: '<p>Gizli taslak.</p>' });
    await work();
    expect(fakeCalls).toHaveLength(0);
    expect(ok(await view()).failure).toContain('değişti');
  });

  test('an old report made from a print application still says so', async () => {
    expect(await reviewed()).toMatchObject({ source: 'CHAPTERS' });
    await ManuscriptReview.updateOne({ bookId: book.id }, { versionId: new mongoose.Types.ObjectId() });
    expect(ok(await view())).toMatchObject({ source: 'PRINT_VERSION' });
  });
});

describe('limits', () => {
  test('a book above the cost limit is not started and says why', async () => {
    ok(await consent());
    process.env.MANUSCRIPT_REVIEW_MAX_USD = '0.001';
    expect(ok(await estimate())).toMatchObject({ withinLimit: false, limitUsd: 0.001 });
    const result = await request();
    expect(code(result)).toBe('COST_LIMIT');
    expect(result.errors[0].message).toContain('USD');
    expect(await AiJob.countDocuments()).toBe(0);
  });

  test('the limit also holds while the review runs', async () => {
    ok(await consent());
    process.env.MANUSCRIPT_REVIEW_MAX_USD = '0.02';
    ok(await request());
    setFakeResponse(item => ({ text: JSON.stringify(notes(item)), finished: true, inputTokens: 90000, outputTokens: 6000 }));
    await work();
    expect(fakeCalls).toHaveLength(1);
    expect(ok(await view())).toMatchObject({ state: 'FAILED', failure: expect.stringContaining('maliyet sınırına') });
  });

  test('a long novel stays below the target cost and every request below 100,000 tokens', () => {
    const chapters = Array.from({ length: 40 }, (_, index) => ({ order: index + 1, title: `${index}`, lines: Array(100).fill('Rüzgâr bütün gece boyunca eski fenerin camlarını dövdü ve bekçi uyuyamadı. '.repeat(3)) }));
    expect(manuscriptMetrics(chapters).words).toBeGreaterThan(100000);
    expect(reviewCost(chapters)).toBeLessThan(0.15);
    const parts = manuscriptParts(chapters);
    expect(parts.every(part => part.reduce((sum, item) => sum + item.text.length, 0) <= 60000 && part.length <= 8)).toBe(true);
    expect(parts.flat().map(item => item.text).join('').replace(/\s/gu, '')).toBe(chapters.flatMap(chapter => chapter.lines).join('').replace(/\s/gu, ''));
  });

  test('one author cannot have any number of texts reviewed', async () => {
    process.env.MANUSCRIPT_REVIEWS_PER_MONTH = '1';
    await reviewed();
    await Chapter.updateOne({ title: 'Bir' }, { content: '<p>Başka metin.</p>' });
    expect(code(await request())).toBe('RATE_LIMITED');
  });

  test('two texts in 30 days by default, whatever happens to the rest', async () => {
    await reviewed();
    for (const [text, expected] of [['İkinci', undefined], ['Üçüncü', 'RATE_LIMITED']]) {
      await Chapter.updateOne({ title: 'Bir' }, { content: `<p>${text} metin.</p>` });
      expect(code(await request())).toBe(expected);
    }
  });

  test('a new review needs the author package; an earlier report stays readable without it', () => onSale(async () => {
    ok(await consent());
    expect(code(await request())).toBe('ENTITLEMENT_REQUIRED');
    expect(await ManuscriptReview.countDocuments()).toBe(0);
    const paid = await subscription(writer, 'AUTHOR');
    await reviewed();
    await Subscription.updateOne({ _id: paid._id }, { status: 'EXPIRED', open: false });
    expect(ok(await view()).state).toBe('DONE');
    await Chapter.updateOne({ title: 'Bir' }, { content: '<p>Yeni metin.</p>' });
    expect(code(await request())).toBe('ENTITLEMENT_REQUIRED');
  }));

  test('switched off, nothing can be started but earlier reports stay readable', async () => {
    await reviewed();
    delete process.env.AI_MANUSCRIPT_REVIEW_ENABLED;
    expect(ok(await estimate()).enabled).toBe(false);
    expect(code(await request())).toBe('FEATURE_DISABLED');
    expect(ok(await view()).state).toBe('DONE');
  });
});

describe('who may see it', () => {
  test('the author and administrators; a publisher only what was shared', async () => {
    await reviewed();
    for (const ask of [view, estimate, request]) {
      expect(code(await ask(null))).toBe('UNAUTHENTICATED');
      expect(code(await ask(other))).toBe('FORBIDDEN');
      expect(code(await ask(publisher))).toBe('FORBIDDEN');
    }
    // Only the author can consent for the text, so an administrator cannot start a review.
    expect(code(await request(admin))).toBe('FORBIDDEN');
    expect(code(await share(true, admin))).toBe('FORBIDDEN');
    expect(code(await forPublisher())).toBe('FORBIDDEN');
    ok(await share(true));
    expect(code(await forPublisher(other))).toBe('FORBIDDEN');
    expect(ok(await forPublisher())).toMatchObject({ title: 'Deniz Feneri', genres: ['Fantastik', 'Polisiye'], audience: 'Yetişkin', contentWarnings: ['Şiddet'] });
    expect(ok(await run('{ publisherCatalog { items { id hasManuscriptReview } } }', publisher)).items).toEqual([{ id: book.id, hasManuscriptReview: true }]);
    await Book.updateOne({ _id: book.id }, { digitalStatus: 'DRAFT', status: 'DRAFT' });
    expect(code(await forPublisher())).toBe('FORBIDDEN');
    await Book.updateOne({ _id: book.id }, { digitalStatus: 'PUBLISHED', status: 'WRITING' });
    ok(await share(false));
    expect(code(await forPublisher())).toBe('FORBIDDEN');
  });

  test('a report about a newer text is not shared by itself', async () => {
    await reviewed(); ok(await share(true));
    answers({ summary: 'İkinci rapor.' });
    await Chapter.updateOne({ title: 'Bir' }, { content: '<p>Başka metin.</p>' });
    ok(await request()); await work();
    expect(ok(await view()).sharedWithPublishers).toBe(false);
    expect(ok(await forPublisher()).summary).toBe('Bir fener bekçisinin öyküsü.');
    ok(await share(true));
    expect(ok(await forPublisher()).summary).toBe('İkinci rapor.');
  });

  test('a deleted account leaves no report behind', async () => {
    await reviewed();
    await deleteAccountCompletely(writer.id);
    expect(await ManuscriptReview.countDocuments()).toBe(0);
    expect(await ManuscriptReviewConsent.countDocuments({ revokedAt: null })).toBe(0);
  });
});

describe('editor scores', () => {
  const save = (reviewId, value, user = admin) => run('mutation($id: ID!, $scores: [ManuscriptScoreInput!]!) { saveManuscriptEditorScore(reviewId: $id, scores: $scores, note: "Not") { scores { key score } note } }', user, { id: reviewId, scores: RUBRIC.map(key => ({ key, score: value })) });

  test('only an administrator scores, and only from 1 to 5', async () => {
    const { id } = await reviewed();
    expect(code(await save(id, 3, writer))).toBe('FORBIDDEN');
    expect(code(await save(id, 6))).toBe('BAD_USER_INPUT');
    ok(await save(id, 2)); ok(await save(id, 4));
    expect(ok(await view(admin)).myEditorScore).toEqual({ scores: RUBRIC.map(key => ({ key, score: 4 })), note: 'Not' });
    expect(ok(await view()).myEditorScore).toBeNull();
  });

  test('the evaluation compares both sides', async () => {
    expect(spearman([1, 2, 3, 4], [2, 4, 6, 8])).toBe(1);
    expect(spearman([1, 2, 3], [3, 2, 1])).toBe(-1);
    expect(spearman([1, 2, 2, 4], [1, 3, 2, 4])).toBe(0.949);
    expect(spearman([3, 3, 3], [1, 2, 3])).toBeNull();
    const make = async (model, editors) => {
      const review = await ManuscriptReview.create({ bookId: new mongoose.Types.ObjectId(), authorId: writer.id, contentHash: `${model}`, consentId: new mongoose.Types.ObjectId(), estimateUsd: 0, metrics: {}, promptVersion: 'v1', report: { rubric: RUBRIC.map(key => ({ key, score: model })) } });
      for (const value of editors) await ManuscriptEditorScore.create({ reviewId: review._id, editorId: new mongoose.Types.ObjectId(), scores: Object.fromEntries(RUBRIC.map(key => [key, value])) });
    };
    await make(1, [2]); await make(3, [2, 4]); await make(5, [4]);
    expect(await evaluateManuscriptReviews()).toMatchObject({ manuscripts: 3, editorScores: 4, promptVersions: ['v1'], rubric: { PLOT: { spearman: 1, meanAbsoluteDifference: 0.667 } }, average: { spearman: 1, meanAbsoluteDifference: 0.667 } });
  });
});

test('metrics match a calculation by hand', () => {
  // 10 words, 19 syllables, 3 sentences; the second line (4 words) is spoken.
  const metrics = manuscriptMetrics([{ lines: ['Ali eve geldi. Kapı açıktı.', '— Kim var orada? Ses yok.'] }]);
  expect(metrics).toMatchObject({ words: 10, chapters: 1, estimatedPages: 1, averageSentenceWords: 2.5, dialogueRatio: 0.5, lexicalDiversity: 1 });
  expect(manuscriptMetrics([]).words).toBe(0);
  const hard = manuscriptMetrics([{ lines: [`${'muvaffakiyetsizleştiricileştiriveremeyebileceklerimizdenmişsinizcesine '.repeat(20)}.`] }]);
  expect(hard.readability).toBe(0);
});

test('similar titles are ranked by shared rare words, across Turkish endings', () => {
  expect(rankByText(['Deniz ve ada', 'Fenerler', 'Bahçe'], 'fenerin denizi fenerci').map(item => item.index)).toEqual([1, 0]);
});
