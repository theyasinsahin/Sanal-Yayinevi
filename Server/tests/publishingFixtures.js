import { graphql } from 'graphql';
import schema from '../src/graphql/schema.js';
import { member } from './subscriptionFixtures.js';
import Book from '../src/models/book.js';
import Chapter from '../src/models/chapter.js';
import ComplimentaryGrant from '../src/models/complimentaryGrant.js';
import PrintInterest from '../src/models/printInterest.js';
import Publisher from '../src/models/publisher.js';
import PublisherPriceTable from '../src/models/publisherPriceTable.js';
import User from '../src/models/user.js';
import { DOSSIER_CONSENT } from '../src/config/legalVersions.js';

export const DAY = 86400000;
let count = 0;
/** Switches the flags of this stage on for one test file; returns the undo. */
export function openPublishing() {
  const names = ['PUBLISHER_OFFERS_ENABLED', 'PRINT_INTEREST_ENABLED'], before = names.map(name => process.env[name]);
  names.forEach(name => { process.env[name] = 'true'; });
  return () => names.forEach((name, index) => { if (before[index] === undefined) delete process.env[name]; else process.env[name] = before[index]; });
}
export const run = async (source, user, variableValues) => graphql({ schema, source, variableValues, contextValue: { user: user && await User.findById(user.id), User, Chapter } });
export const code = result => result.errors?.[0].extensions.code;
/** The data, or the error as a failed test. */
export const ok = async promise => { const result = await promise; if (result.errors) throw result.errors[0]; return result.data; };
export const adult = (extra = {}) => member({ birthDate: '1990-05-20', birthDateSource: 'USER', ...extra });
/** An author with the author package. */
export async function writer(extra) {
  const user = await adult(extra);
  await ComplimentaryGrant.create({ userId: user._id, plan: 'AUTHOR', startsAt: new Date(Date.now() - DAY), endsAt: new Date(Date.now() + 30 * DAY), reason: 'Deneme', grantedBy: user._id });
  return user;
}
export async function finishedBook(author, extra = {}, chapters = ['Birinci bölümün metni burada.', 'İkinci bölümün metni burada.']) {
  const book = await Book.create({ title: 'Fener', description: 'Bir deniz feneri.', authorId: author._id, status: 'COMPLETED', digitalStatus: 'PUBLISHED', writingStatus: 'COMPLETED', ...extra });
  const made = [];
  for (const text of chapters) made.push(await Chapter.create({ bookId: book._id, authorId: author._id, title: `Bölüm ${made.length + 1}`, content: `<p>${text}</p>` }));
  return { book, chapters: made };
}
/** People who said "Basılsa alırım", written straight to the database. */
export async function interested(book, amount, extra = {}) {
  const people = await User.insertMany(Array.from({ length: amount }, () => { const name = `okur${++count}`; return { username: name, fullName: `Okur Kişi ${count}`, email: `${name}@okur.test`, password: 'hash', isVerified: true, ...extra }; }));
  await PrintInterest.insertMany(people.map(user => ({ bookId: book._id, userId: user._id })));
  return people;
}
export const priceRow = (extra = {}) => ({ size: 'CM_13_5X21', pagesMin: 16, pagesMax: 320, paper: 'ENZO', cover: 'KARTON', innerColor: 'BLACK', tiers: [{ quantity: 500, unitMinor: 9000 }, { quantity: 1000, unitMinor: 7000 }], ...extra });
export const specs = (extra = {}) => ({ size: 'CM_13_5X21', pages: 200, paper: 'ENZO', cover: 'KARTON', innerColor: 'BLACK', quantity: 500, ...extra });
/** A partner that authors can see: one member, templates and a valid price table. */
export async function partner(extra = {}) {
  const user = await member({ role: 'PUBLISHER', fullName: 'Yayınevi Çalışanı' }), name = `Yayınevi ${++count}`;
  const publisher = await Publisher.create({ name, shortName: name, shortNameKey: name.toLowerCase(), isPartner: true, contractVersion: 'v1', memberIds: [user._id], interestThreshold: 100, dealTemplates: [
    { type: 'TRADITIONAL', title: 'Klasik', royaltyPercent: 10, authorCostPercent: 0 }, { type: 'CO_PUBLISHING', title: 'Ortak', royaltyPercent: 25, authorCostPercent: 50 },
  ], ...extra });
  const row = priceRow();
  await PublisherPriceTable.create({ publisherId: publisher._id, version: 1, validUntil: new Date(Date.now() + 60 * DAY), rows: [{ ...row, tiers: row.tiers.map(tier => ({ ...tier, totalMinor: tier.quantity * tier.unitMinor })) }] });
  return { user, publisher };
}
export const requestInput = ({ book, chapters }, publisher, extra = {}) => ({ bookId: book.id, publisherId: publisher.id, specs: specs(), priceTableVersion: 1, sampleChapterIds: [chapters[0].id],
  message: 'Merhaba, kitabımı görüşmek isterim.', consent: { publisherId: publisher.id, version: DOSSIER_CONSENT.version }, ...extra });
export const SEND = 'mutation($input: OfferRequestInput!) { sendOfferRequest(input: $input) { id status } }';
export const send = (author, work, publisher, extra) => run(SEND, author, { input: requestInput(work, publisher, extra) });
