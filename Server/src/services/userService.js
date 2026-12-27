import { eraseModerationRecords } from './moderationService.js';
import { moderate } from './moderation/cases.js';
import { codeEmail, emailChangedEmail, passwordResetEmail, registrationEmail } from '../emails/templates.js';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { GraphQLError } from 'graphql';

import * as FollowService from './followService.js';
import Genre from '../models/genre.js';
import { saveUserPreference } from './recommendationService.js';
import Book from '../models/book.js';
import User from '../models/user.js';
import Quote from '../models/quote.js';
import Comment from '../models/comment.js';
import ParagraphComment from '../models/paragraphComment.js';
import QuoteComment from '../models/quoteComment.js';
import Message from '../models/message.js';
import AuthorSubscription from '../models/authorSubscription.js';
import ReadingProgress from '../models/readingProgress.js';
import { cancelRenewalsOf, closeSubscriptionsOf } from './subscriptionService.js';
import { eraseManuscriptReviews } from './manuscriptReviewService.js';
import ChapterReaderStat from '../models/chapterReaderStat.js';
import BookExport from '../models/bookExport.js';
import ReadingDay from '../models/readingDay.js';
import SharedHighlight from '../models/sharedHighlight.js';
import ReadingGoal from '../models/readingGoal.js';
import { erasePersonalRecommendations } from './personalRecommendationService.js';
import WeeklyReport from '../models/weeklyReport.js';
import YearInReview from '../models/yearInReview.js';
import { eraseNotebook } from './notebookService.js';
import HighlightMute from '../models/highlightMute.js';
import { eraseRoomRecords } from './sessionHostService.js';
import ComplimentaryGrant from '../models/complimentaryGrant.js';
import UserBlock from '../models/userBlock.js';

import { consumeEmailCode, sendEmailCode } from './emailCodeService.js';
import { birthDateNeeded, parseBirthDate } from './birthDateService.js';
import transporter from '../config/smtp.js';

import * as BookService from './bookService.js';
import * as SessionService from './sessionService.js';

import { validatePassword } from '../utils/passwordValidation.js';
import { normalizeContactDetails } from '../utils/contactDetails.js';

import '../config/environment.js';


import { OAuth2Client } from 'google-auth-library';
import { paginate } from '../security/pagination.js';
import { sendPendingWelcome } from './betikAccountService.js';
import { requireNewUsername, generateAvailableUsername, changeUsername, usernameTaken } from './usernameService.js';
import { eraseOfferRecords } from './offerRetention.js';
import PrintInterest from '../models/printInterest.js';
import RoadmapVote from '../models/roadmapVote.js';

const emailPattern = email => new RegExp(`^${email.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
const tokenHash = value => crypto.createHash('sha256').update(value).digest('hex');
const normalizeEmail = email => {
  if (typeof email !== 'string' || email.length > 254 || !/^[^\s@<>,;:"\\]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email.trim())) throw new Error('Geçerli bir e-posta girin.');
  return email.trim().toLowerCase();
};
// Username rules live in usernamePolicy; availability and name changes in usernameService.
const resetResponse = () => ({ code: 200, message: 'Kayıtlı bir hesap varsa sıfırlama isteğiniz alındı. E-postanızı ve spam klasörünü kontrol edin; ulaşmazsa biraz sonra tekrar deneyin.' });
// Equal bcrypt work also for nonexistent/deleted accounts.
const dummyPasswordHash = '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

// ── Hesap: E-posta Değiştirme ─────────────────────────────────────
export const changeEmail = async (userId, { newEmail, currentPassword }) => {
  const user = await User.findOne({ _id: userId, isDeleted: false });
  if (!user) throw new Error('Kullanıcı bulunamadı.');

  newEmail = normalizeEmail(newEmail);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail) || newEmail.length > 254) throw new Error('Geçerli bir e-posta girin.');
  if (user.email.toLowerCase() === newEmail) throw new Error('Yeni e-posta mevcut adresinizden farklı olmalı.');

  // Mevcut şifre doğrulaması
  const valid = await bcrypt.compare(currentPassword, user.password);
  if (!valid) throw new Error('Mevcut şifre hatalı.');

  // Yeni e-posta başka biri tarafından kullanılıyor mu?
  const taken = await User.findOne({ email: emailPattern(newEmail), _id: { $ne: userId } });
  if (taken) throw new Error('Bu e-posta adresi zaten kullanılıyor.');

  const previousEmail = user.email;
  user.email = newEmail;
  user.isVerified = false;
  user.authVersion = (user.authVersion ?? 0) + 1;
  user.resetPasswordToken = null;
  user.resetPasswordExpires = null;
  await user.save();

  // The account change already succeeded; SMTP failure must not report it as a failed mutation.
  try {
    const delivery = await transporter.sendMail({
      from: { name: 'Betik', address: process.env.EMAIL_USER }, to: newEmail, bcc: previousEmail, ...emailChangedEmail(),
    });
    if (!delivery.accepted?.length) throw new Error('E-posta kabul edilmedi.');
    return { code: 200, message: 'E-posta güncellendi. Bilgilendirme e-postası gönderildi.' };
  } catch {
    return { code: 200, message: 'E-posta güncellendi; bilgilendirme e-postası gönderilemedi.' };
  }
};

// ── Hesap: Değişen e-postayı yeniden doğrulama ────────────────────
export const requestEmailVerification = async user => {
  if (user.isVerified) throw new GraphQLError('E-posta adresin zaten doğrulanmış.', { extensions: { code: 'CONFLICT' } });
  try { await sendEmailCode(user.email, code => codeEmail({ code, purpose: 'EMAIL' })); }
  catch { throw new GraphQLError('E-posta şu anda gönderilemiyor. Lütfen biraz sonra tekrar deneyin.', { extensions: { code: 'EMAIL_UNAVAILABLE' } }); }
  return { code: 200, message: 'Doğrulama kodu e-posta adresine gönderildi.' };
};
export const confirmEmailVerification = async (user, code) => {
  try { await consumeEmailCode(user.email, code); }
  catch (error) { throw new GraphQLError(error.message, { extensions: { code: 'BAD_USER_INPUT' } }); }
  // The address in the filter: the code says nothing about one set in the meantime.
  const verified = await User.findOneAndUpdate({ _id: user._id, email: user.email, isDeleted: false }, { $set: { isVerified: true } }, { returnDocument: 'after' });
  if (!verified) throw new GraphQLError('E-posta adresin değişmiş. Yeni bir kod iste.', { extensions: { code: 'CONFLICT' } });
  return verified;
};

// ── Hesap: Doğum tarihi ───────────────────────────────────────────
/** Whoever was never asked gives the date once; a given date can be corrected once, after that support does it. */
export const updateBirthDate = async (user, birthDate) => {
  parseBirthDate(birthDate);
  if (!birthDateNeeded(user) && user.birthDate === birthDate) return user;
  const first = birthDateNeeded(user);
  const updated = await User.findOneAndUpdate({ _id: user._id, isDeleted: false, ...(first ? { birthDateSource: { $ne: 'USER' } } : { birthDateSource: 'USER', birthDateCorrectedAt: null }) },
    { $set: { birthDate, birthDateSource: 'USER', birthDateCorrectedAt: first ? null : new Date() } }, { returnDocument: 'after' });
  if (!updated) throw new GraphQLError('Doğum tarihi bir kez düzeltilebilir. Yeniden değiştirmek için destek ekibine yaz.', { extensions: { code: 'CONFLICT' } });
  return updated;
};

export const forgotPassword = async (email) => {
  email = normalizeEmail(email);
  const user = await User.findOne({ email: emailPattern(email), isDeleted: false, loginBlocked: { $ne: true } });
  // Güvenlik için kullanıcı bulunamasa da aynı mesajı dön
  if (!user) return resetResponse();

  // Güvenli random token üret
  const token = crypto.randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + 60 * 60 * 1000); // 1 saat

  // Token'ı DB'ye kaydet
  const previousReset = { resetPasswordToken: user.resetPasswordToken || null, resetPasswordExpires: user.resetPasswordExpires || null };
  user.resetPasswordToken = tokenHash(token);
  user.resetPasswordExpires = expires;
  await user.save();

  // Sıfırlama linki
  const resetUrl = `${process.env.CLIENT_URL}/reset-password/${token}`;

  try { await transporter.sendMail({
    from: { name: 'Betik', address: process.env.EMAIL_USER },
    to: email,
    ...passwordResetEmail({ resetUrl }),
  }); } catch {
    console.error('SECURITY_PASSWORD_RESET_DELIVERY_FAILED');
    // A failed resend must not invalidate a link already in the user's inbox.
    // Compare the new token so concurrent successful requests are never undone.
    try { await User.updateOne({ _id: user._id, resetPasswordToken: tokenHash(token) }, { $set: previousReset }); }
    catch { console.error('SECURITY_PASSWORD_RESET_ROLLBACK_FAILED'); }
  }

  return resetResponse();
};

// ── Hesap: Şifre Değiştirme ───────────────────────────────────────
export const changePassword = async (userId, { currentPassword, newPassword }) => {
  const user = await User.findOne({ _id: userId, isDeleted: false });
  if (!user) throw new Error('Kullanıcı bulunamadı.');

  const valid = await bcrypt.compare(currentPassword, user.password);
  if (!valid) throw new Error('Mevcut şifre hatalı.');

  const passwordError = validatePassword(newPassword);
  if (passwordError) throw new Error(passwordError);

  user.password = await bcrypt.hash(newPassword, 12);
  user.resetPasswordToken = null;
  user.resetPasswordExpires = null;
  user.authVersion = (user.authVersion ?? 0) + 1;
  await user.save();

  return { code: 200, message: 'Şifre başarıyla değiştirildi.' };
};

// ── Ayarlar: Gizlilik ─────────────────────────────────────────────
export const updatePrivacySettings = async (userId, input) => {
  const user = await User.findOne({ _id: userId, isDeleted: false });
  if (!user) throw new Error('Kullanıcı bulunamadı.');

  user.privacySettings ??= {};
  Object.assign(user.privacySettings, Object.fromEntries(Object.entries(input).filter(([, value]) => value !== null)));
  user.markModified('privacySettings');
  return user.save();
};

// ── Ayarlar: Bildirimler ──────────────────────────────────────────
export const updateNotificationSettings = async (userId, input) => {
  const user = await User.findOne({ _id: userId, isDeleted: false });
  if (!user) throw new Error('Kullanıcı bulunamadı.');

  user.notificationSettings ??= {};
  Object.assign(user.notificationSettings, Object.fromEntries(Object.entries(input).filter(([, value]) => value !== null)));
  user.markModified('notificationSettings');
  return user.save();
};

// ── Ayarlar: Yazar Tercihleri ─────────────────────────────────────
export const updateAuthorSettings = async (userId, input) => {
  const user = await User.findOne({ _id: userId, isDeleted: false });
  if (!user) throw new Error('Kullanıcı bulunamadı.');

  if (input.copyrightNote && input.copyrightNote.length > 300) {
    throw new Error('Telif notu en fazla 300 karakter olabilir.');
  }

  if (input.weeklyWordGoal != null && (!Number.isSafeInteger(input.weeklyWordGoal) || input.weeklyWordGoal < 0)) {
    throw new Error('Kelime hedefi sıfır veya pozitif bir tam sayı olmalı.');
  }
  if (input.preferredGenres) {
    const genres = await Genre.find({ name: { $in: input.preferredGenres }, isActive: true, classificationVersion: 1 });
    if (genres.length !== new Set(input.preferredGenres).size) throw new Error('Geçersiz kitap türü.');
    await saveUserPreference(userId, genres.map(genre => genre._id));
  }
  user.authorSettings ??= {};
  const { copyrightNote, weeklyWordGoal, preferredGenres, publishingVisible } = input;
  if (copyrightNote != null) user.authorSettings.copyrightNote = copyrightNote;
  if ('weeklyWordGoal' in input) user.authorSettings.weeklyWordGoal = weeklyWordGoal;
  if (preferredGenres != null) user.authorSettings.preferredGenres = preferredGenres;
  if (publishingVisible != null) user.authorSettings.publishingVisible = publishingVisible;
  user.markModified('authorSettings');
  return user.save();
};

// ── Hesap Yönetimi: Devre Dışı Bırakma ───────────────────────────
// Not: Bu, isDeleted'ten AYRI bir durum. Kullanıcı istediği zaman
// tekrar giriş yaparak hesabını aktive edebilir (mevcut akış korunuyor).
export const deactivateAccount = async (userId) => {
  const user = await User.findOne({ _id: userId, isDeleted: false });
  if (!user) throw new Error('Kullanıcı bulunamadı.');

  user.isActive = false;
  user.authVersion = (user.authVersion ?? 0) + 1;
  await user.save();
  await cancelRenewalsOf(user._id);

  return { code: 200, message: 'Hesabınız devre dışı bırakıldı.' };
};

// ── Hesap Yönetimi: Hesabı Silme (SOFT DELETE) ───────────────────
// Projedeki hiçbir silme işlemi hard-delete olmadığı için bu fonksiyon
// hiçbir dökümanı veritabanından gerçekten silmiyor. Sırasıyla:
//   1) Kullanıcının kitaplarını BookService.softDeleteBook ile soft-delete
//      eder (bu da otomatik olarak o kitapların chapter/comment/quote'larını
//      cascade soft-delete eder ve diğer kullanıcıların
//      savedBooks/usersBooks/followedBooks listelerinden çıkarır).
//   2) Kullanıcının kendi yazdığı alıntıları (Quote) soft-delete eder
//      (başkasının kitabına yazdığı alıntılar dahil).
//   3) Kullanıcının açtığı okuma oturumlarını (Session) ve o oturumlara
//      yazdığı SessionEntry'leri soft-delete eder.
//   4) Kullanıcının kendisini isDeleted:true, deletedAt:now ve
//      isActive:false olarak işaretler.
//   5) Diğer kullanıcıların followers/following listelerinden bu
//      kullanıcının referansını çıkarır (ilişki listesi temizliği —
//      hiçbir dökümanı silmez).
//
// NOT (düzeltilen buglar): Önceki kod `Book.find({ author: objectId })`
// ve `Quote.deleteMany({ user: objectId })` kullanıyordu; gerçek alan
// adları `authorId` ve `userId`. Ayrıca `Session.deleteMany({ book: {...} })`
// çağrısı hiçbir işe yaramıyordu çünkü Session şemasında hiç `book` alanı
// yok — Session'lar bir kitaba değil `createdBy` ile doğrudan kullanıcıya
// bağlı. Bu sürümde doğru alan adları ve doğru ilişki kullanılıyor.
/**
 * Okuma ilerlemesi, bölüm okuma süreleri, paylaştığı çizgiler, sessize alma ve engelleme kayıtları. Başkalarının aldığı
 * sessize alma/engelleme kayıtları da silinir: silinen hesap geri dönmez ve kayıt yalnız onun kimliğini taşır.
 * Başkasının paylaştığı çizgilerden yalnız bu kişi alıcı olarak çıkarılır; kimseye gösterilecek alıcısı kalmayan çizgi silinir.
 */
export async function eraseLinkedRecords(objectId) {
  // Lines shown to nobody but this member go; personal lines of others, which have no recipient, stay.
  await SharedHighlight.deleteMany({ recipients: [objectId] });
  await Promise.all([
    AuthorSubscription.deleteMany({ $or: [{ subscriberId: objectId }, { authorId: objectId }] }),
    ReadingProgress.deleteMany({ userId: objectId }),
    ComplimentaryGrant.deleteMany({ userId: objectId }),
    ChapterReaderStat.deleteMany({ userId: objectId }),
    ReadingDay.deleteMany({ userId: objectId }),
    BookExport.deleteMany({ authorId: objectId }),
    eraseRoomRecords(objectId),
    PrintInterest.deleteMany({ userId: objectId }),
    RoadmapVote.deleteMany({ userId: objectId }),
    eraseOfferRecords(objectId),
    eraseModerationRecords(objectId),
    eraseManuscriptReviews(objectId),
    closeSubscriptionsOf(objectId),
    SharedHighlight.deleteMany({ ownerId: objectId }),
    eraseNotebook(objectId),
    WeeklyReport.deleteMany({ userId: objectId }),
    YearInReview.deleteMany({ userId: objectId }),
    ReadingGoal.deleteMany({ userId: objectId }),
    erasePersonalRecommendations(objectId),
    HighlightMute.deleteMany({ $or: [{ userId: objectId }, { mutedUserId: objectId }] }),
    UserBlock.deleteMany({ $or: [{ blockerId: objectId }, { blockedId: objectId }] }),
    SharedHighlight.updateMany({ $or: [{ recipients: objectId }, { hiddenBy: objectId }] }, { $pull: { recipients: objectId, hiddenBy: objectId } }),
  ]);
}

export const deleteAccountCompletely = async (userId) => {
  const objectId = new mongoose.Types.ObjectId(userId);
  const now = new Date();

  // 1) Kullanıcının kitaplarını soft-delete et (chapter/comment/quote cascade'i dahil)
  const userBooks = await Book.find({ authorId: objectId, isDeleted: false }).select('_id');
  for (const book of userBooks) {
    await BookService.softDeleteBook(book._id);
  }

  // 2) Kullanıcının kendi yazdığı alıntıları soft-delete et
  await Quote.updateMany(
    { userId: objectId, isDeleted: false },
    { isDeleted: true, deletedAt: now }
  );

  // 3) Kullanıcının açtığı oturumları ve oturum girdilerini soft-delete et
  await SessionService.softDeleteSessionsByUserId(objectId);
  await SessionService.softDeleteSessionEntriesByUserId(objectId);

  await Promise.all([
    Comment.updateMany({ userId: objectId }, { isDeleted: true, deletedAt: now }),
    ParagraphComment.updateMany({ userId: objectId }, { isDeleted: true, deletedAt: now }),
    QuoteComment.updateMany({ userId: objectId }, { isDeleted: true, deletedAt: now }),
    Message.updateMany({ senderId: objectId }, { isDeleted: true, deletedAt: now }),
  ]);

  // 4) Diğer kullanıcılardan bu kişiyi takipçi/takip listesinden çıkar
  await User.updateMany(
    { $or: [{ followers: objectId }, { following: objectId }] },
    { $pull: { followers: objectId, following: objectId } },
  );

  // 5) Yalnız bu kişiye bağlı kayıtları gerçekten sil (mantıksal silme yeterli değil: çizgilerde kitaptan alınmış metin var).
  //    Hepsi tekrar çalıştırılabilir; yarıda kalırsa hesap henüz silinmiş sayılmaz ve istek tekrarlanabilir.
  await eraseLinkedRecords(objectId);

  // 6) Kullanıcıyı SOFT-DELETE et; telefon ve sosyal hesapları silinmiş kayıtta tutma
  await User.findByIdAndUpdate(objectId, {
    isDeleted: true,
    deletedAt: now,
    isActive: false,
    contactDetails: [],
    $unset: { birthDate: 1, birthDateSource: 1, birthDateCorrectedAt: 1, personalRecommendations: 1 },
  });

  return { code: 200, message: 'Hesabınız silindi.' };
};

export const resetPassword = async (token, newPassword) => {
  // Token'ı DB'de ara, süresi dolmamış olmalı
  const passwordError = validatePassword(newPassword);
  if (passwordError) throw new GraphQLError(passwordError, { extensions: { code: 'BAD_USER_INPUT' } });

  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw new GraphQLError('Geçersiz veya süresi dolmuş bağlantı.', { extensions: { code: 'BAD_USER_INPUT' } });
  const hashed = await bcrypt.hash(newPassword, 12);
  // One conditional write consumes the token and revokes every earlier session.
  const changed = await User.updateOne({ resetPasswordToken: tokenHash(token), resetPasswordExpires: { $gt: new Date() }, isDeleted: false, loginBlocked: { $ne: true } }, {
    $set: { password: hashed, resetPasswordToken: null, resetPasswordExpires: null }, $inc: { authVersion: 1 },
  });
  if (!changed.modifiedCount) throw new GraphQLError('Geçersiz veya süresi dolmuş bağlantı.', { extensions: { code: 'BAD_USER_INPUT' } });

  return { code: 200, message: 'Şifreniz başarıyla güncellendi.' };
};

const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

// ── Google credential doğrulama — ORTAK ÇEKİRDEK ─────────────────
// Hem GraphQL mutation'ı (googleAuth, popup akışı için) hem de
// REST /auth/google/callback route'u (redirect akışı için) bu
// fonksiyonu kullanır. Böylece iki farklı giriş noktasında Google
// doğrulama/kullanıcı oluşturma mantığı birbirinden sapmaz.
// The callback route turns these into specific login-page messages instead of one generic failure.
// Its own key: a registration token can never be used as a session, nor the other way round.
const registrationSecret = () => crypto.createHmac('sha256', process.env.JWT_SECRET).update('google-registration').digest('hex');
const googleFailure = (message, googleCode) => Object.assign(new Error(message), { googleCode });

export const authenticateWithGoogleCredential = async (idToken, { requireNonce = false } = {}) => {
  if (process.env.BETIK_DOCKER_DEV === 'true'
    && (process.env.DEV_EXTERNAL_INTEGRATIONS !== 'true' || !process.env.GOOGLE_CLIENT_ID)) {
    throw new Error('Google girişi bu geliştirme ortamında kapalı.');
  }
  // 1. Google'dan token'ı doğrula
  const ticket = await client.verifyIdToken({
    idToken,
    audience: process.env.GOOGLE_CLIENT_ID,
  });

  // 2. Kullanıcı bilgilerini al
  const payload = ticket.getPayload();
  if (!payload || payload.email_verified !== true || typeof payload.sub !== 'string' || !payload.sub || !process.env.GOOGLE_CLIENT_ID) throw new Error('Google hesabı doğrulanamadı.');
  const email = normalizeEmail(payload.email), { name, picture } = payload;
  if (requireNonce && !/^[a-f0-9]{64}$/.test(payload.nonce || '')) throw new Error('Google giriş isteği doğrulanamadı.');

  let highResPicture = "";
  if (picture) {
    highResPicture = picture.replace(/=s\d+-c/g, '=s500-c');
  }

  // 3. Veritabanında bu maille kayıtlı (silinmemiş) kullanıcı var mı bak
  let user = await User.findOne({ googleSubject: payload.sub, isDeleted: false });
  if (!user) {
    user = await User.findOne({ email: emailPattern(email), isDeleted: false });
    if (user && (user.googleSubject && user.googleSubject !== payload.sub || !email.endsWith('@gmail.com') && !payload.hd)) throw googleFailure('Bu hesaba mevcut parolanızla giriş yapın; Google bağlantısı ayrıca doğrulanmalıdır.', 'google_use_password');
  }

  if (!user) {
    // Silinmiş bir hesapla aynı e-posta varsa net bir hata ver
    if (await User.exists({ email, isDeleted: true })) throw googleFailure('Bu e-posta adresine ait hesap silinmiş.', 'account_deleted');
    // 4. Yeni kişi: hesap, doğum tarihi verilince açılır (completeGoogleRegistration).
    const fullName = name || email.split('@')[0];
    const registrationToken = jwt.sign({ sub: payload.sub, email, fullName, picture: highResPicture }, registrationSecret(), { expiresIn: '15m' });
    return { token: null, user: null, registrationToken, fullName, loginNonce: payload.nonce };
  }

  if (user.loginBlocked) throw new Error('Giriş bilgileri geçersiz.');
  if (!user.googleSubject) user.googleSubject = payload.sub;
  if (!user.isActive) user.isActive = true;
  if (user.isModified()) await user.save();
  await sendPendingWelcome(user);

  // 5. Kendi JWT token'ını üret
  const authToken = jwt.sign({ userId: user._id, version: user.authVersion ?? 0 }, process.env.JWT_SECRET, { expiresIn: '1d' });

  return { token: authToken, user, loginNonce: payload.nonce };
};

const accountExists = () => new GraphQLError('Bu hesap zaten açılmış. Google ile giriş yap.', { extensions: { code: 'CONFLICT' } });
/**
 * Second step for somebody new from Google. The signed token stands for the Google answer that was just verified;
 * it opens an account and never signs in to an existing one.
 */
export const completeGoogleRegistration = async ({ registrationToken, birthDate }) => {
  let google;
  try { google = jwt.verify(registrationToken, registrationSecret(), { algorithms: ['HS256'], maxAge: '15m' }); }
  catch { throw new GraphQLError('Google ile kaydın süresi doldu. Google ile yeniden devam et.', { extensions: { code: 'REGISTRATION_EXPIRED' } }); }
  parseBirthDate(birthDate);
  const { sub, email, fullName, picture } = google;
  if (await User.exists({ $or: [{ googleSubject: sub, isDeleted: false }, { email: emailPattern(email) }] })) throw accountExists();

  // Ad soyaddan müsait bir kullanıcı adı seçilir; aynı anda başka biri aynı adı alırsa sıradaki adla tekrar denenir.
  const password = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12);
  let user;
  for (let attempt = 0; ; attempt++) {
    user = new User({ fullName, email, username: await generateAvailableUsername({ fullName, email }), password, googleSubject: sub, birthDate, birthDateSource: 'USER', isVerified: true, profilePicture: picture, welcomePending: true });
    try { await user.save(); break; } catch (failure) {
      if (failure?.code !== 11000) throw failure;
      if (!failure.keyPattern?.username && !failure.keyPattern?.usernameKey) throw accountExists();
      if (attempt >= 4) throw failure;
    }
  }
  await sendPendingWelcome(user);
  return { token: jwt.sign({ userId: user._id, version: user.authVersion ?? 0 }, process.env.JWT_SECRET, { expiresIn: '1d' }), user };
};

// GraphQL mutation — mevcut popup akışını kullanan istemciler için korunuyor
export const googleAuth = async (token) => {
  return authenticateWithGoogleCredential(token);
};

export const findUserById = async (id, { includeDeleted = false } = {}) => {
  const query = { _id: id };
  if (!includeDeleted) { query.isDeleted = false; query.isActive = { $ne: false }; }
  return await User.findOne(query);
};

export const findUserByEmail = async (email) => {
  return await User.findOne({ email, isDeleted: false });
};

export const findUserByUsername = async (username) => {
  return await User.findOne({ username, isDeleted: false, isActive: { $ne: false } });
};

export const getAllUsers = async (options = {}) => {
  return await paginate(User.find({ isDeleted: false, isActive: { $ne: false } }).sort({ _id: 1 }), options);
};

// Takipçi/Takip edilen işlemleri için helper
export const getUserWithFollowing = async (id) => {
  return await User.findOne({ _id: id, isDeleted: false }).populate('following');
};

export const getUserWithFollowers = async (id) => {
  return await User.findOne({ _id: id, isDeleted: false }).populate('followers');
};

// 1. ADIM: KOD GÖNDERME
export const sendRegistrationCode = async (email, username) => {
  email = normalizeEmail(email);
  // Kullanıcı adları profillerde zaten herkese açık; alınmışsa bunu açıkça söyleriz. E-posta için
  // hesap varlığını ele vermemek adına eski birleşik mesaj korunur.
  username = await requireNewUsername(username);
  const existingUser = await User.findOne({ email: emailPattern(email) });
  if (existingUser) throw new Error('E-posta veya kullanıcı adı zaten kullanımda.');

  await sendEmailCode(email, code => registrationEmail({ code, username }));

  return { code: 200, message: 'Doğrulama kodu e-postanıza gönderildi.' };
};

// 2. ADIM: ASIL KAYIT (REGISTER)
export const registerUser = async ({ username, fullName, email, password, code, birthDate }, { startSession = false } = {}) => {
  email = normalizeEmail(email);
  username = await requireNewUsername(username);
  if (typeof fullName !== 'string' || fullName.trim().length < 2 || fullName.length > 120) throw new Error('Ad soyad 2–120 karakter olmalı.');
  moderate('PROFILE', { fullName }, { lexiconOnly: ['fullName'], holdable: false });
  const passwordError = validatePassword(password);
  if (passwordError) throw new Error(passwordError);
  parseBirthDate(birthDate);

  await consumeEmailCode(email, code);
  const hashedPassword = await bcrypt.hash(password, 12);
  const user = new User({ username, fullName: fullName.trim(), email, password: hashedPassword, birthDate, birthDateSource: 'USER', isVerified: true, welcomePending: true });
  try { await user.save(); } catch (failure) {
    if (failure?.code === 11000 && (failure.keyPattern?.username || failure.keyPattern?.usernameKey)) throw usernameTaken();
    throw failure;
  }
  await sendPendingWelcome(user);

  if (startSession) {
    try {
      const token = jwt.sign({ userId: user._id, version: user.authVersion ?? 0 }, process.env.JWT_SECRET, { expiresIn: '1d' });
      return { code: 200, message: 'Kayıt başarıyla tamamlandı.', token, user };
    } catch {
      return { code: 200, message: 'Hesabınız oluşturuldu. Devam etmek için giriş yapın.', token: null, user: null };
    }
  }
  return { code: 200, message: 'Kayıt başarıyla tamamlandı.' };
};

// LOGIN
export const loginUser = async (email, password) => {
  email = normalizeEmail(email);
  if (typeof password !== 'string' || password.length > 4096) throw new Error('Giriş bilgileri geçersiz.');
  const user = await User.findOne({ email: emailPattern(email) });
  const valid = await bcrypt.compare(password, user?.password || dummyPasswordHash);
  if (!user || user.isDeleted || user.loginBlocked || !valid) throw new Error('Giriş bilgileri geçersiz.');

  // Devre dışı bırakılmış hesap — giriş yaptığı için otomatik yeniden aktive et
  // (DangerZone.jsx'teki "giriş yaparak hesabınızı yeniden aktif edebilirsiniz" metniyle tutarlı)
  if (!user.isActive) {
    user.isActive = true;
    await user.save();
  }
  await sendPendingWelcome(user);

  const token = jwt.sign({ userId: user._id, version: user.authVersion ?? 0 }, process.env.JWT_SECRET, { expiresIn: '1d' });
  return { token, user };
};

// Compatibility for older clients: toggling now requests approval, never auto-follows.
export const toggleFollow = async (currentUserId, targetUserId) => {
  const status = await FollowService.getFollowStatus(currentUserId, targetUserId);
  if (status === 'FOLLOWING') return FollowService.unfollowUser(currentUserId, targetUserId);
  if (status === 'PENDING') return FollowService.cancelFollowRequest(currentUserId, targetUserId);
  return FollowService.requestFollow(currentUserId, targetUserId);
};

// TOGGLE SAVE BOOK
export const toggleSaveBook = async (userId, bookId) => {
  const user = await User.findOne({ _id: userId, isDeleted: false });
  if (!user) throw new Error('Kullanıcı bulunamadı.');

  if (user.savedBooks.includes(bookId)) {
    await User.findByIdAndUpdate(userId, { $pull: { savedBooks: bookId } });
  } else {
    await User.findByIdAndUpdate(userId, { $addToSet: { savedBooks: bookId } });
  }
  return await User.findById(userId);
};

export const getSavedBooksByUserId = async (userId) => {
  const user = await User.findOne({ _id: userId, isDeleted: false }).populate({
    path: 'savedBooks',
    match: { isDeleted: false },
  });
  return user?.savedBooks || [];
};

export const getUsersBooksByUserId = async (userId) => {
  const user = await User.findOne({ _id: userId, isDeleted: false }).populate({
    path: 'usersBooks',
    match: { isDeleted: false },
  });
  return user?.usersBooks || [];
};

export const findUsersByIds = async (userIds) => {
  if (!userIds || userIds.length === 0) return [];
  return await User.find({ _id: { $in: userIds }, isDeleted: false, isActive: { $ne: false } });
};

// Profil güncelleme: kullanıcı adı değişikliği kurallara, 30 gün sınırına ve eski adın 30 gün
// saklanmasına tabidir; diğer alanlar önceki gibi yazılır.
export const updateProfile = async (user, { username, contactDetails, maskPersonalInfo, ...rest }) => {
  // Checked first, so an invalid number or link never leaves a half-saved profile with a new username.
  // A name passes only through the word list: a real name must never be mistaken for personal data to hide.
  const changed = Object.fromEntries(['fullName', 'bio'].filter(key => typeof rest[key] === 'string' && rest[key] !== user[key]).map(key => [key, rest[key]]));
  const check = moderate('PROFILE', changed, { maskPersonalInfo, lexiconOnly: ['fullName'], holdable: false });
  const contacts = contactDetails == null ? null : normalizeContactDetails(contactDetails);
  if (typeof username === 'string' && username.trim() && username.trim() !== user.username) await changeUsername(user, username);
  const fields = Object.fromEntries(Object.entries({ ...rest, ...check.values }).filter(([key, value]) => ['fullName', 'bio', 'profilePicture'].includes(key) && value !== undefined));
  if (contacts) fields.contactDetails = contacts;
  if (!Object.keys(fields).length) return user;
  Object.assign(user, fields);
  const saved = await user.save();
  await check.record(user, { authorId: user._id });
  return saved;
};
