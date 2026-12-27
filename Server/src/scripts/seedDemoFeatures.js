// Sample data for the paid packages and the publisher talks, on top of ./dev demo, so that their screens are not empty.
// Development only (Docker guard below).
//
//   ./dev features            add it (safe to repeat)
//   ./dev features --remove   delete exactly these records; ./dev demo --remove deletes the demo members themselves
//
// Gift packages open the locked features: aylin has Yazar, baris Okur, selin Ev Sahibi, zeynep Betik Yerlisi.
// kerem and cem have none, to look at the locked screens and to try buying.
import '../config/environment.js';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import mongoose from 'mongoose';
import Book from '../models/book.js';
import Chapter from '../models/chapter.js';
import ChapterReaderStat from '../models/chapterReaderStat.js';
import ComplimentaryGrant from '../models/complimentaryGrant.js';
import Genre from '../models/genre.js';
import OfferMessage from '../models/offerMessage.js';
import OfferRequest from '../models/offerRequest.js';
import PrintInterest from '../models/printInterest.js';
import Publisher from '../models/publisher.js';
import PublisherOffer from '../models/publisherOffer.js';
import PublisherPriceTable from '../models/publisherPriceTable.js';
import ReadingDay from '../models/readingDay.js';
import ReadingGoal from '../models/readingGoal.js';
import ReadingProgress from '../models/readingProgress.js';
import RoadmapItem from '../models/roadmapItem.js';
import RoadmapVote from '../models/roadmapVote.js';
import Session from '../models/session.js';
import SessionEvent from '../models/sessionEvent.js';
import SessionNote from '../models/sessionNote.js';
import SuccessFee from '../models/successFee.js';
import User from '../models/user.js';
import { assertDockerDevelopment } from '../config/dockerDevelopment.js';
import { PAPERS, TRIM_SIZES } from '../config/publishing.js';
import { books, demoEmailDomain, people, sessions } from '../data/demoContent.js';
import { refreshDiscovery } from '../services/publisherDiscoveryService.js';

const DAY = 86400000, READERS = 130;
const MODELS = [User, ComplimentaryGrant, Publisher, PublisherPriceTable, PrintInterest, ReadingProgress, ReadingDay, ReadingGoal, OfferRequest, OfferMessage, PublisherOffer, SuccessFee, RoadmapItem, RoadmapVote, SessionEvent, SessionNote, ChapterReaderStat];
// The demo's own records use d301…d312; these start at d340, so either set can be removed alone.
const recordId = (kind, n) => new mongoose.Types.ObjectId(`d3${kind.toString(16).padStart(2, '0')}${n.toString(16).padStart(20, '0')}`);
const oid = (Model, n) => recordId(0x40 + MODELS.indexOf(Model), n);
const member = key => recordId(1, people.findIndex(person => person.key === key) + 1);
const bookId = key => recordId(2, books.findIndex(book => book.key === key) + 1);
const roomId = title => recordId(8, sessions.findIndex(session => session.title.startsWith(title)) + 1);
// Mongoose would write today as the creation date.
const put = (Model, n, doc) => { const at = doc.createdAt || new Date(); return Model.updateOne({ _id: oid(Model, n) }, { $setOnInsert: { ...doc, ...(Model.schema.options.timestamps && { createdAt: at, updatedAt: at }) } }, { upsert: true, timestamps: false, runValidators: true, setDefaultsOnInsert: true }); };

export async function removeDemoFeatures() {
  const range = { $gte: recordId(0x40, 0), $lt: recordId(0x40 + MODELS.length, 0) }, removed = {};
  for (const Model of MODELS) removed[Model.modelName] = (await Model.deleteMany({ _id: range })).deletedCount;
  await Session.updateOne({ _id: roomId('Mektup') }, { $unset: { coHostIds: 1 }, $set: { rules: '' } });
  await refreshDiscovery();
  return removed;
}

const priceRows = Object.keys(TRIM_SIZES).slice(0, 3).flatMap((size, sizeIndex) => Object.keys(PAPERS).slice(0, 3).flatMap((paper, paperIndex) => [[16, 160], [161, 320], [321, 640]].map(([pagesMin, pagesMax], step) => ({
  size, paper, cover: 'KARTON', innerColor: 'BLACK', pagesMin, pagesMax,
  tiers: [100, 250, 500, 1000].map((quantity, tier) => { const unitMinor = 6200 + sizeIndex * 700 + paperIndex * 500 + step * 2600 - tier * 1100; return { quantity, unitMinor, totalMinor: unitMinor * quantity }; }),
}))));

export async function seedDemoFeatures({ now = new Date() } = {}) {
  const ago = days => new Date(now.getTime() - days * DAY), ahead = days => ago(-days);
  if (!await User.exists({ _id: member('aylin') })) throw new Error('Run ./dev demo first.');
  await Promise.all(MODELS.map(Model => Model.init()));
  await User.updateMany({ _id: { $in: people.map(person => member(person.key)) }, birthDateSource: { $ne: 'USER' } }, { $set: { birthDate: '1992-04-17', birthDateSource: 'USER' } });

  for (const [index, [key, plan]] of [['aylin', 'AUTHOR'], ['baris', 'READER'], ['selin', 'HOST'], ['zeynep', 'BUNDLE']].entries()) {
    await put(ComplimentaryGrant, index + 1, { userId: member(key), plan, startsAt: ago(60), endsAt: ahead(365), reason: 'Yerel örnek içerik', grantedBy: recordId(1, 1) });
  }

  // ── readers who finished books and would buy them in print; they cannot sign in ──
  const finished = { liman: 130, kat: 74, fener: 31, okuma: 12, piyano: 4 };
  for (let n = 1; n <= READERS; n++) {
    await put(User, n, { username: `ornek.okur${n}`, fullName: `Örnek Okur ${n}`, email: `okur${n}@${demoEmailDomain}`, password: 'no-login', isVerified: true, isActive: true, createdAt: ago(80 - n % 60) });
  }
  let row = 0;
  for (const [key, count] of Object.entries(finished)) for (let n = 1; n <= count; n++) {
    const done = n % 5 !== 0; row += 1;
    await put(ReadingProgress, row, { userId: oid(User, n), bookId: bookId(key), completedChapters: [], isCompleted: done, completedAt: done ? ago(n % 40 + 1) : null, lastReadAt: ago(n % 40) });
    if (done) await put(PrintInterest, row, { userId: oid(User, n), bookId: bookId(key) });
  }

  // ── the partner publisher ──
  const genres = (await Genre.find({ slug: { $in: ['edebi-kurgu', 'polisiye', 'dram', 'tarihi-kurgu'] } }).select('_id').lean()).map(genre => genre._id);
  await put(Publisher, 1, { name: 'Gölge Yayınları', shortName: 'Gölge', shortNameKey: 'golge', isPartner: true, isActive: true, contractVersion: 'ornek-1', memberIds: [member('golge')], genreIds: genres,
    interestThreshold: 100, responseDays: 14, intro: 'Yeni sesleri raflara taşıyan bağımsız bir yayınevi. (Örnek kayıt; gerçek bir yayınevi değildir.)',
    dealTemplates: [
      { type: 'TRADITIONAL', title: 'Klasik yayın', summary: 'Basım, dağıtım ve tanıtım masrafının tamamı yayınevine aittir.', royaltyPercent: 10, authorCostPercent: 0 },
      { type: 'CO_PUBLISHING', title: 'Ortak yayın', summary: 'Basım masrafı paylaşılır, telif oranı yükselir.', royaltyPercent: 25, authorCostPercent: 40 },
      { type: 'AUTHOR_FUNDED', title: 'Yazar katkılı basım', summary: 'Basım masrafını yazar karşılar, dağıtımı yayınevi yapar.', royaltyPercent: 45, authorCostPercent: 100 },
    ], successFeeRule: { kind: 'PERCENT_OF_FIRST_PRINT', percent: 5, chargeAuthorFunded: false } });
  await put(PublisherPriceTable, 1, { publisherId: oid(Publisher, 1), version: 1, validUntil: ahead(90), savedBy: member('golge'), rows: priceRows });

  // ── one request in talks, one offer waiting for its author, one signed deal ──
  const liman = await Book.findById(bookId('liman')).lean(), chapters = await Chapter.find({ bookId: liman._id, isHidden: { $ne: true } }).sort({ createdAt: 1 }).lean();
  // Fewer readers in every next chapter, for the author's reader analysis.
  for (const [index, chapter] of chapters.entries()) for (let n = 1; n <= 40 - index * 9; n++) {
    await put(ChapterReaderStat, index * 100 + n, { userId: n <= 3 ? member(['baris', 'zeynep', 'nehir'][n - 1]) : oid(User, n), bookId: liman._id, chapterId: chapter._id, firstReadAt: ago(n % 30 + 1), lastReadAt: ago(n % 30), seconds: 90 + n * 7 });
  }
  await put(OfferRequest, 1, { bookId: liman._id, authorId: member('aylin'), publisherId: oid(Publisher, 1), status: 'REPLIED', open: true, createdAt: ago(5),
    specs: { size: 'CM_13_5X21', pages: 224, paper: 'ENZO', cover: 'KARTON', innerColor: 'BLACK', quantity: 500 },
    dossierSnapshot: { title: liman.title, authorName: 'Aylin Demir', summary: liman.description, genres: ['Edebî Kurgu', 'Dram'], wordCount: 61200, chapterCount: chapters.length,
      sampleChapters: chapters.slice(0, 1).map(chapter => ({ title: chapter.title, text: chapter.content.replace(/<\/p>/gu, '\n\n').replace(/<[^>]*>/gu, '').trim() })),
      readerCount: finished.liman, completionRate: 80, interestCount: 104, takenAt: ago(5) },
    consent: { version: 'ornek', at: ago(5) },
    statusHistory: [{ status: 'SENT', at: ago(5), by: 'AUTHOR' }, { status: 'VIEWED', at: ago(4), by: 'PUBLISHER' }, { status: 'REPLIED', at: ago(3), by: 'PUBLISHER' }] });
  await put(OfferMessage, 1, { parentType: 'REQUEST', parentId: oid(OfferRequest, 1), side: 'AUTHOR', senderId: member('aylin'), text: 'Merhaba, romanımı okurlarım basılı da istiyor. Görüşmek isterim.', createdAt: ago(5) });
  await put(OfferMessage, 2, { parentType: 'REQUEST', parentId: oid(OfferRequest, 1), side: 'PUBLISHER', senderId: member('golge'), text: 'Örnek bölümü beğenerek okuduk. İlk baskı için 500 adet düşünüyoruz, sizin beklentiniz nedir?', createdAt: ago(3) });
  await put(PublisherOffer, 1, { publisherId: oid(Publisher, 1), bookId: bookId('kat'), authorId: member('kerem'), bookTitle: 'Üçüncü Kat Cinayeti', dealType: 'TRADITIONAL', validUntil: ahead(21), createdAt: ago(1),
    terms: { royaltyPercent: 12, advance: true, printRun: 1000, rightsYears: 5, ebookRights: false, notes: 'Polisiye dizimiz için düşünüyoruz.' }, statusHistory: [{ status: 'SENT', at: ago(1), by: 'PUBLISHER' }] });
  const deal = { type: 'TRADITIONAL', firstPrintMinor: 4500000, state: 'CONFIRMED', reportedAt: ago(9), answeredAt: ago(8) };
  await put(PublisherOffer, 2, { publisherId: oid(Publisher, 1), bookId: bookId('fener'), authorId: member('deniz'), bookTitle: 'Fener Bekçisinin Defteri', dealType: 'TRADITIONAL', validUntil: ahead(5), createdAt: ago(20),
    terms: { royaltyPercent: 10, advance: false, printRun: 750, rightsYears: 4, ebookRights: true, notes: '' }, status: 'ACCEPTED_FOR_TALKS', deal, statusHistory: [{ status: 'SENT', at: ago(20), by: 'PUBLISHER' }, { status: 'ACCEPTED_FOR_TALKS', at: ago(16), by: 'AUTHOR' }] });
  await put(SuccessFee, 1, { publisherId: oid(Publisher, 1), bookId: bookId('fener'), sourceType: 'OFFER', sourceId: oid(PublisherOffer, 2), dealType: 'TRADITIONAL', reportedAt: ago(9), confirmedAt: ago(8), amountMinor: 225000,
    rule: { kind: 'PERCENT_OF_FIRST_PRINT', percent: 5, chargeAuthorFunded: false }, status: 'PENDING_INVOICE' });

  // ── five weeks of reading for the report and the goals ──
  const today = new Date(new Date(now.getTime() + 3 * 3600000).setUTCHours(0, 0, 0, 0) - 3 * 3600000);
  for (const [who, key] of ['baris', 'zeynep'].entries()) for (let back = 0; back < 35; back++) {
    if ((back + who) % 4 === 3) continue;
    await put(ReadingDay, who * 100 + back + 1, { userId: member(key), bookId: bookId(back % 9 < 5 ? 'liman' : 'kat'), day: new Date(today.getTime() - back * DAY), seconds: 60 * (14 + back * 7 % 30), chapterIds: [recordId(3, back % 4 + 1)] });
    if (!back) await put(ReadingGoal, who + 1, { userId: member(key), period: 'WEEKLY', kind: 'MINUTES', target: 150, startsAt: ago(21) });
  }

  // ── rooms and roadmap ──
  const room = roomId('Mektup');
  await Session.updateOne({ _id: room }, { $set: { coHostIds: [member('zeynep')], rules: 'Mektuplar odada kalır. Eleştiri metne, nezaket yazana.' } });
  await put(SessionEvent, 1, { sessionId: room, createdBy: member('selin'), title: 'Birlikte mektup yazıyoruz', startsAt: ahead(3), durationMinutes: 90 });
  await put(SessionEvent, 2, { sessionId: roomId('Polisiye'), createdBy: member('kerem'), title: 'Kilitli oda gecesi', startsAt: ahead(6), durationMinutes: 60 });
  await put(SessionNote, 1, { sessionId: room, authorId: member('selin'), text: 'Geçen buluşmada yarım kalan mektupları konuştuk. Gelecek hafta herkes hiç göndermediği bir mektubu getirsin.', publishedAt: ago(4) });
  const items = [['Sesli okuma', 'Bölümleri dinleyebilmek.', 'PLANNED', 34], ['Okuma arkadaşı', 'Bir arkadaşla aynı kitabı aynı hızda okumak.', 'PLANNED', 21], ['Okuma kulübü takvimi', 'Kulübünün buluşmalarını tek takvimde görmek.', 'BUILDING', 0], ['Alıntı defteri', 'Altını çizdiklerin ve alıntıların tek yerde.', 'DONE', 0]];
  for (const [index, [title, description, status, votes]] of items.entries()) {
    await put(RoadmapItem, index + 1, { title, description, status });
    for (let n = 1; n <= votes; n++) await put(RoadmapVote, index * 100 + n, { itemId: oid(RoadmapItem, index + 1), userId: oid(User, n) });
  }
  return { readers: READERS, booksForPublishers: await refreshDiscovery() };
}

async function main() {
  assertDockerDevelopment();
  await mongoose.connect(process.env.MONGO_URI);
  try { console.log(JSON.stringify(process.argv.includes('--remove') ? { removed: await removeDemoFeatures() } : await seedDemoFeatures())); }
  finally { await mongoose.disconnect(); }
}
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch(error => { console.error('Sample features failed:', error.message); process.exitCode = 1; });
}
