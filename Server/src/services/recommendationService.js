// src/services/recommendationService.js
import { inactiveUserIds } from '../utils/activeUsers.js';
import Genre from '../models/genre.js';
import Book from '../models/book.js';
import Comment from '../models/comment.js';
import Quote from '../models/quote.js';
import User from '../models/user.js';
import UserPreference from '../models/userPreference.js';
import ReadingProgress from '../models/readingProgress.js';
import { completionTime, readerChapters } from './readingProgressService.js';

// --- AĞIRLIKLAR ---
const W = {
  LIKED_GENRE:     10,
  SAVED_GENRE:      8,
  COMMENTED_GENRE:  6,
  QUOTED_GENRE:     4,
  SOCIAL:           5,
  POPULARITY:       3,
  FRESHNESS:        2,
  ONBOARDING:       7,
};

// --- YARDIMCI: Tür → ağırlık haritası oluştur ---
const buildGenreWeightMap = (bookList, weight) => {
  const map = {};
  for (const book of bookList) {
    for (const genreId of book.genreIds || []) {
      const key = genreId.toString();
      map[key] = (map[key] || 0) + weight;
    }
  }
  return map;
};

// --- YARDIMCI: İki haritayı birleştir ---
const mergeMaps = (base, incoming) => {
  for (const [key, val] of Object.entries(incoming)) {
    base[key] = (base[key] || 0) + val;
  }
  return base;
};

// --- ANA FONKSİYON ---
export const getRecommendations = async (userId, { limit = 10, offset = 0 } = {}) => {

  // 1. Kullanıcı verisini çek
  const user = await User.findById(userId).lean();
  if (!user) throw new Error('Kullanıcı bulunamadı.');

  const savedBookIds    = user.savedBooks?.map(id => id.toString())    ?? [];
  const followingIds    = user.following  ?? [];

  // 2. Kullanıcının etkileşimde bulunduğu kitapları çek
  const [likedBooks, savedBooks, commentedBooks, quotedBooks, readBooks] = await Promise.all([
    Book.find({ likedBy: userId }).select('genreIds').lean(),
    Book.find({ _id: { $in: user.savedBooks } }).select('genreIds').lean(),
    Comment.find({ userId }).select('bookId').lean().then(async (comments) => {
      const ids = [...new Set(comments.map(c => c.bookId?.toString()).filter(Boolean))];
      return Book.find({ _id: { $in: ids } }).select('genreIds').lean();
    }),
    Quote.find({ userId, isRepost: false }).select('bookId').lean().then(async (quotes) => {
      const ids = [...new Set(quotes.map(q => q.bookId?.toString()).filter(Boolean))];
      return Book.find({ _id: { $in: ids } }).select('genreIds').lean();
    }),
    ReadingProgress.find({ userId }).select('bookId').lean(),
  ]);

  // 3. Tür ağırlık haritasını oluştur
  let genreWeights = {};
  mergeMaps(genreWeights, buildGenreWeightMap(likedBooks,     W.LIKED_GENRE));
  mergeMaps(genreWeights, buildGenreWeightMap(savedBooks,     W.SAVED_GENRE));
  mergeMaps(genreWeights, buildGenreWeightMap(commentedBooks, W.COMMENTED_GENRE));
  mergeMaps(genreWeights, buildGenreWeightMap(quotedBooks,    W.QUOTED_GENRE));

  // 4. Onboarding tercihleri (henüz etkileşim yoksa temel sinyal)
  const preference = await UserPreference.findOne({ userId }).lean();
  if (preference?.onboardingCompleted && preference.preferredGenres?.length > 0) {
    for (const genreId of preference.preferredGenres) {
      const key = genreId.toString();
      // Davranışsal veri yoksa onboarding daha ağır basar, varsa katkı azalır
      const hasSignal = Object.keys(genreWeights).length > 0;
      genreWeights[key] = (genreWeights[key] || 0) + (hasSignal ? W.ONBOARDING / 2 : W.ONBOARDING);
    }
  }

  // 5. Sosyal sinyal: takip edilenlerin beğendikleri kitapların türleri
  if (followingIds.length > 0) {
    const followingLikedBooks = await Book.find({
      likedBy: { $in: followingIds },
    }).select('genreIds').lean();
    mergeMaps(genreWeights, buildGenreWeightMap(followingLikedBooks, W.SOCIAL));
  }

  // 6. Zaten etkileşimde olunan kitapları hariç tut
  const readBookIds = readBooks.map(r => r.bookId?.toString()).filter(Boolean);
  const excludedIds = [...new Set([...savedBookIds, ...readBookIds])];

  // 7. Aday kitapları çek (yayımlanmış ve taslak olmayanlar)
  const now = Date.now();
  const thirtyDaysAgo = new Date(now - 30 * 24 * 60 * 60 * 1000);

  const candidates = await Book.find({
    kind: { $ne: 'PRINTED' },
    status: { $in: ['WRITING', 'COMPLETED', 'FUNDING', 'FUNDED', 'PUBLISHED'] },
    _id: { $nin: [userId, ...excludedIds] },  // yazarın kendi kitapları da çıkabilir isteğe göre
    isDeleted: false,
    authorId: { $ne: userId, $nin: await inactiveUserIds() },                // kullanıcının kendi kitaplarını önerme
  })
  .select('_id urlSlug title authorId formatId genreIds tagIds narrativeFeatureIds targetAudienceId contentWarningIds classificationStatus imageUrl stats likedBy createdAt status digitalStatus isDeleted kind description publishDate');

  // 8. Her adaya skor hesapla
  const reasonGenres = [likedBooks, savedBooks, commentedBooks, quotedBooks].map(books => buildGenreWeightMap(books, 1));
  const preferredGenreIds = new Set((preference?.preferredGenres || []).map(String));
  const followingIdSet = new Set(followingIds.map(String));
  const scored = candidates.map((book) => {
    let score = 0;
    const reasons = [];

    const genreKey = (book.genreIds || []).map(String).sort((a, b) => (genreWeights[b] || 0) - (genreWeights[a] || 0))[0];

    // Tür skoru
    if (genreKey && genreWeights[genreKey]) {
      score += genreWeights[genreKey];

      // Reason mantığı: en güçlü sinyale göre açıklama üret
      if (reasonGenres[0][genreKey])          reasons.push('LIKED_GENRE');
      else if (reasonGenres[1][genreKey])     reasons.push('SAVED_GENRE');
      else if (reasonGenres[2][genreKey]) reasons.push('COMMENTED_GENRE');
      else if (reasonGenres[3][genreKey])    reasons.push('QUOTED_GENRE');
      else if (preferredGenreIds.has(genreKey))
                                                                  reasons.push('ONBOARDING_GENRE');
    }

    // Sosyal skor
    const likedByFollowing = book.likedBy?.some(id =>
      followingIdSet.has(id.toString())
    );
    if (likedByFollowing) {
      score += W.SOCIAL;
      reasons.push('SOCIAL');
    }

    // Popülerlik skoru
    const popularityScore =
      (book.stats?.likes  ?? 0) * 0.6 +
      (book.stats?.views  ?? 0) * 0.1 +
      (book.stats?.shares ?? 0) * 0.3;
    score += Math.min(popularityScore * W.POPULARITY / 100, W.POPULARITY);

    // Tazelik bonusu
    if (book.createdAt && new Date(book.createdAt) > thirtyDaysAgo) {
      score += W.FRESHNESS;
      if (reasons.length === 0) reasons.push('NEW');
    }

    // Eğer hiç sinyal yoksa genel popülerlik önermesi
    if (reasons.length === 0) reasons.push('POPULAR');

    return {
      book,
      score,
      reason: reasons[0], // en güçlü neden
    };
  });

  // 9. Skora göre sırala, offset/limit uygula
  scored.sort((a, b) => b.score - a.score);
  const paginated = scored.slice(offset, offset + limit);

  return paginated.map(({ book, score, reason }) => ({
    score,
    reason,
    book: {
        ...book.toObject(),
        id: book._id.toString(),
    },
}));
};

// --- OKUMA İLERLEMESİ ---
export const markChapterAsRead = async (userId, bookId, chapterId) => {
  const chapters = await readerChapters(userId, bookId);
  if (!chapters.some(chapter => chapter.canReadContent && String(chapter._id) === String(chapterId))) throw new Error('Bu bölüm kitapta bulunamadı.');
  const progress = await ReadingProgress.findOneAndUpdate(
    { userId, bookId },
    {
      $addToSet: { completedChapters: chapterId },
      $set:      { lastReadAt: new Date() },
    },
    { upsert: true, returnDocument: 'after' }
  );

  const completed = chapters.length > 0 && chapters.every(chapter => chapter.canReadContent) ? { $setIsSubset: [chapters.map(chapter => chapter._id), { $ifNull: ['$completedChapters', []] }] } : false;
  return ReadingProgress.findByIdAndUpdate(progress._id, [{ $set: { isCompleted: completed, completedAt: completionTime(completed, new Date()) } }], { returnDocument: 'after', updatePipeline: true }).exec();
};

export const getReadingProgress = async (userId, bookId) => {
  return await ReadingProgress.findOne({ userId, bookId }).lean();
};

export const getUserReadingHistory = async (userId) => {
  return await ReadingProgress.find({ userId })
    .sort({ lastReadAt: -1 })
    .populate('bookId', 'title imageUrl authorId')
    .lean();
};

// --- ONBOARDING ---
export const saveUserPreference = async (userId, genreIds) => {
  const unique = [...new Set(genreIds.map(String))];
  const genres = await Genre.find({ _id: { $in: unique }, isActive: true, classificationVersion: 1 });
  if (genres.length !== unique.length) throw new Error('Geçersiz kitap türü.');
  await User.findByIdAndUpdate(userId, { 'authorSettings.preferredGenres': genres.map(genre => genre.name) });
  return await UserPreference.findOneAndUpdate(
    { userId },
    {
      $set: {
        preferredGenres:     genreIds,
        onboardingCompleted: true,      // her durumda true yaz
      },
    },
    { upsert: true, returnDocument: 'after' }         // returnDocument: 'after' → güncellenmiş dökümanı döndür
  );
};

export const getUserPreference = async (userId) => {
  return await UserPreference.findOne({ userId }).populate('preferredGenres');
};
