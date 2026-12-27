import { connect, clearDatabase, closeDatabase } from './db.js';
import { member, onSale, subscription } from './subscriptionFixtures.js';
import Book from '../src/models/book.js';
import Chapter from '../src/models/chapter.js';
import ReadingDay from '../src/models/readingDay.js';
import ReadingGoal from '../src/models/readingGoal.js';
import ReadingProgress from '../src/models/readingProgress.js';
import Subscription from '../src/models/subscription.js';
import { readingGoals, removeReadingGoal, setReadingGoal } from '../src/services/readingGoalService.js';
import { markChapterAsRead } from '../src/services/recommendationService.js';
import { saveReadingProgress } from '../src/services/readingProgressService.js';

const at = value => new Date(`${value}+03:00`), NOW = at('2027-01-13T12:00:00');
let reader, context;
beforeAll(connect, 60000);
afterAll(closeDatabase);
beforeEach(async () => { process.env.READING_HISTORY_ENABLED = 'true'; reader = await member(); await subscription(reader, 'READER'); context = { user: reader }; });
afterEach(async () => { delete process.env.READING_HISTORY_ENABLED; await clearDatabase(); });
const read = (day, minutes) => ReadingDay.create({ userId: reader._id, bookId: reader._id, day: at(`${day}T00:00:00`), seconds: minutes * 60 });
const goals = (now = NOW) => readingGoals({ user: reader }, {}, { now });
const set = (values, now = NOW) => setReadingGoal({ user: reader }, { period: 'WEEKLY', kind: 'MINUTES', target: 60, ...values }, { now });

test('counts the running week and month in Istanbul days', async () => {
  await read('2027-01-10', 500); await read('2027-01-11', 20); await read('2027-01-13', 15); await read('2027-01-18', 90);
  expect(await set()).toMatchObject({ value: 35, target: 60, periodEndsAt: at('2027-01-18T00:00:00'), past: [], measurable: true });
  expect(await set({ period: 'MONTHLY', target: 700 })).toMatchObject({ value: 625, periodEndsAt: at('2027-02-01T00:00:00') });
  expect((await goals(at('2027-01-19T08:00:00'))).find(goal => goal.period === 'WEEKLY')).toMatchObject({ value: 90, past: [{ startsAt: at('2027-01-11T00:00:00'), value: 35, reached: false }] });
});

test('a new goal replaces the one of the same kind; two at once leave one', async () => {
  await set(); await set({ target: 90 });
  const results = await Promise.allSettled([set({ target: 100 }), set({ target: 110 })]);
  expect(results.some(result => result.status === 'fulfilled')).toBe(true);
  expect(await ReadingGoal.countDocuments({ active: true })).toBe(1);
  await removeReadingGoal(context, { id: String((await goals())[0]._id) });
  expect(await goals()).toEqual([]);
  await expect(removeReadingGoal({ user: await member() }, { id: String((await ReadingGoal.findOne())._id) })).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
});

test('a personal challenge ends after its last day', async () => {
  expect((await set({ days: 30 })).endsAt).toEqual(at('2027-02-12T00:00:00'));
  expect(await goals(at('2027-02-11T23:59:00'))).toHaveLength(1);
  expect(await goals(at('2027-02-12T00:00:00'))).toEqual([]);
});

test('finished books count in the period they were finished in, once', async () => {
  const author = await member(), book = await Book.create({ title: 'Fener', authorId: author._id, status: 'WRITING', digitalStatus: 'PUBLISHED' });
  const chapter = await Chapter.create({ title: 'Bir', bookId: book._id, authorId: author._id, content: '<p>Metin.</p>' });
  await saveReadingProgress(reader._id, { bookId: book.id, chapterId: chapter.id, completedChapterIds: [chapter.id] });
  const { completedAt } = await ReadingProgress.findOne().lean();
  expect(Date.now() - completedAt).toBeLessThan(10000);
  await markChapterAsRead(reader._id, book.id, chapter.id);
  await saveReadingProgress(reader._id, { bookId: book.id, chapterId: chapter.id, completedChapterIds: [chapter.id] });
  expect((await ReadingProgress.findOne().lean()).completedAt).toEqual(completedAt);
  expect(await set({ kind: 'BOOKS', target: 2 }, new Date())).toMatchObject({ value: 1 });
  // A new chapter reopens the book.
  await Chapter.create({ title: 'İki', bookId: book._id, authorId: author._id, content: '<p>Metin.</p>' });
  await saveReadingProgress(reader._id, { bookId: book.id, chapterId: chapter.id, completedChapterIds: [chapter.id] });
  expect(await ReadingProgress.findOne().lean()).toMatchObject({ isCompleted: false, completedAt: null });
});

test('refuses impossible targets, and setting one without the package', () => onSale(async () => {
  for (const values of [{ target: 0 }, { target: 20000 }, { kind: 'BOOKS', target: 51 }, { days: 3 }]) await expect(set(values)).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
  await set(); await Subscription.updateMany({}, { status: 'EXPIRED', open: false });
  expect(await goals()).toHaveLength(1);
  await expect(set()).rejects.toMatchObject({ extensions: { code: 'ENTITLEMENT_REQUIRED', entitlement: 'READER_GOALS' } });
}));
test('says that minutes cannot be measured while the reading history is off', async () => { delete process.env.READING_HISTORY_ENABLED; expect(await set()).toMatchObject({ measurable: false }); });
