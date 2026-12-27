// src/services/sessionService.js
import bcrypt from 'bcryptjs';
import { heldFilter } from '../utils/moderationVisibility.js';
import { moderate } from './moderation/cases.js';
import { notifyUser } from './notificationService.js';
import { notifyMentions } from './mentionService.js';
import { notifyAuthorSubscribers } from './authorSubscriptionService.js';
import { openingRight } from './sessionAllowanceService.js';
import { isSessionManager } from '../utils/sessionManagers.js';
import { inactiveUserIds } from '../utils/activeUsers.js';
import * as entitlements from './entitlementService.js';
import Book from '../models/book.js';
import Session from '../models/session.js';
import SessionEntry from '../models/sessionEntry.js';
import User from '../models/user.js';
import { pubsub } from '../config/pubsub.js';
import { GraphQLError } from 'graphql';

import * as ScoreService from './scoreService.js';
import { normalizeSessionCover } from '../utils/sessionCover.js';
import { checkRate, consumeRate } from '../security/rateLimit.js';

const NEW_SESSION_ENTRY = 'NEW_SESSION_ENTRY';
const ENTRIES_PER_PAGE = 30;

async function validSessionCode(session, accessCode, userId, context) {
  const req = context?.req || context?.socketRequest;
  const identities = req ? [`ip:${req.ip || req.socket?.remoteAddress || 'unknown'}`, ...(userId ? [`user:${userId}`] : [])] : [];
  const scope = `private-session-code:${session.id}`, windowMs = 15 * 60000;
  for (const identity of identities) await checkRate(scope, identity, 10, windowMs);
  const valid = typeof accessCode === 'string' && accessCode.length <= 72 && session.accessCode && await bcrypt.compare(accessCode.trim(), session.accessCode);
  if (!valid) for (const identity of identities) await consumeRate(scope, identity, 10, windowMs);
  return Boolean(valid);
}

// Takipçiye özel odaya takipçi olmadan gelen kişi kodlu bir hata alır; istemci bununla
// odaya almadan uyarı gösterir. Kurucunun adı zaten oda listesinde herkese açıktır.
async function followersOnlyError(session, userId) {
  const creatorId = session.createdBy?._id || session.createdBy;
  const creator = session.createdBy?.username ? session.createdBy : await User.findById(creatorId).select('username fullName');
  return new GraphQLError(userId ? 'Bu odaya yalnızca kurucusunun takipçileri girebilir.' : 'Bu odaya yalnızca kurucusunun takipçileri girebilir. Lütfen giriş yapın.', {
    extensions: { code: 'SESSION_FOLLOWERS_ONLY', requiresLogin: !userId,
      creator: creator ? { id: String(creator._id), username: creator.username, fullName: creator.fullName || null } : null },
  });
}

// --- YARDIMCI: Kullanıcı erişim kontrolü ---
const checkAccess = async (session, userId) => {
  if (!session.isActive) throw new Error('Bu oda kapatılmış.');

  if (session.type === 'OPEN') return true;

  if (session.type === 'FOLLOWERS_ONLY') {
    const creator = await User.findById(session.createdBy).select('followers');
    const isFollower = creator?.followers
      ?.map(id => id.toString())
      .includes(userId.toString());
    if (!isFollower && !isSessionManager(session, userId)) {
      throw await followersOnlyError(session, userId);
    }
    return true;
  }

  if (session.type === 'PRIVATE') {
    throw new Error('Özel odalara girmek için erişim kodu gereklidir.');
  }
};

// --- YARDIMCI: SessionEntry'yi serialize et ---
const populateEntry = (query) => {
  return query.populate('userId', 'username fullName profilePicture');
};

async function mentionSession(userId, session, content, entryId) {
  const creator = session.type === 'FOLLOWERS_ONLY' ? await User.findById(session.createdBy).select('followers') : null;
  const participants = session.type === 'PRIVATE'
    ? new Set([String(session.createdBy), ...(session.coHostIds || []).map(String), ...(await SessionEntry.distinct('userId', { sessionId: session._id, isDeleted: false })).map(String)]) : null;
  return notifyMentions({ actorId: userId, content, type: 'SESSION_MENTION', message: `${session.title} odasında etiketlendin.`,
    meta: { sessionId: String(session._id), ...(entryId ? { entryId: String(entryId) } : {}) },
    canAccess: recipient => session.type === 'FOLLOWERS_ONLY'
      ? isSessionManager(session, recipient._id) || creator?.followers.some(id => String(id) === String(recipient._id))
      : session.type !== 'PRIVATE' || participants.has(String(recipient._id)),
  });
}

// --- SESSION ---
// Not: Tüm okuma sorguları varsayılan olarak isDeleted:false filtreli.
// Silinmiş bir oturuma erişim, "Oturum bulunamadı" hatasıyla sonuçlanır
// (query zaten sonuç döndürmediği için ekstra kontrol gerekmiyor).

export const createSession = async (userId, input) => {
  const right = await openingRight(userId, input.type);
  if (!right.freeAfter) return openSession(userId, input);
  await Session.init(); // The index is what keeps two requests at once from using one monthly right twice.
  try { return await openSession(userId, input, 'ROOM', right.freeAfter); }
  catch (error) { if (error.code === 11000 && error.keyPattern?.freeAfter) throw right.used(); throw error; }
};

const betaRoomError = (message, code) => new GraphQLError(message, { extensions: { code } });
/** The one private room of an author for test readers. It comes with the author package and does not use the monthly room. */
export async function createBetaRoom(context, input) {
  const userId = context.user?._id || context.user?.id;
  await entitlements.require(context, 'AUTHOR_BETA_ROOM');
  if (input.type !== 'PRIVATE') throw betaRoomError('Beta okur odası özel oda olmalı.', 'BAD_USER_INPUT');
  if (!await Book.exists({ authorId: userId, isDeleted: false, kind: { $ne: 'PRINTED' } })) throw betaRoomError('Beta okur odası için önce bir kitap oluştur.', 'BAD_USER_INPUT');
  await Session.init(); // The index is what keeps two requests at once from opening two rooms.
  try { return await openSession(userId, input, 'BETA'); }
  catch (error) {
    if (error.code === 11000 && error.keyPattern?.createdBy) throw betaRoomError('Zaten açık bir beta okur odan var. Yenisini açmak için önce onu kapat.', 'CONFLICT');
    throw error;
  }
}

async function openSession(userId, input, purpose = 'ROOM', freeAfter) {
  const { type, accessCode, tags } = input;
  // Only open rooms are public; the texts of closed ones are looked at when somebody reports them.
  const check = type === 'OPEN' ? moderate('SESSION', { title: input.title, description: input.description }, { maskPersonalInfo: input.maskPersonalInfo, holdable: false }) : null;
  const { title, description } = check?.values ?? input;
  if (description?.length > 500) throw new GraphQLError('Oda açıklaması en çok 500 karakter olabilir.', { extensions: { code: 'BAD_USER_INPUT' } });

  // PRIVATE ise accessCode zorunlu
  if (type === 'PRIVATE') {
    if (!accessCode || accessCode.trim().length < 4) {
      throw new Error('Özel odalar için en az 4 karakterli bir erişim kodu gereklidir.');
    }
  }

  const sessionData = {
    title,
    description: description ?? '',
    coverImageUrl: normalizeSessionCover(input.coverImageUrl),
    type,
    purpose,
    createdBy: userId,
    tags: tags ?? [],
    ...(freeAfter && { freeAfter }),
  };

  // PRIVATE ise kodu hashle
  if (type === 'PRIVATE' && accessCode) {
    sessionData.accessCode = await bcrypt.hash(accessCode.trim(), 10);
  }

  const session = new Session(sessionData);
  await session.save();
  await check?.record(session, { authorId: userId });

  await mentionSession(userId, session, session.description);

  // Only open rooms are announced; followers-only and private rooms are not public.
  if (type === 'OPEN') {
    User.findById(userId).select('username fullName').lean()
      .then(author => notifyAuthorSubscribers(userId, 'publicRoom', { subjectId: session.id, title: `${author?.fullName || author?.username || 'Bir yazar'} yeni bir oda açtı`,
        message: `"${session.title}" odası herkese açık.`, meta: { sessionId: String(session.id) } }))
      .catch(error => console.error('Yazar zili bildirimi gönderilemedi:', error.message));
  }

  return Session.findById(session._id).populate('createdBy', 'username fullName profilePicture');
}

export const getSessions = async (limit = 20, offset = 0, viewerId = null) => {
  // The name of a beta room can give away an unpublished book, so only its owner finds it in the list.
  const listed = { $or: [{ purpose: { $ne: 'BETA' } }, ...(viewerId ? [{ createdBy: viewerId }, { coHostIds: viewerId }] : [])] };
  return Session.find({ isActive: true, isDeleted: false, createdBy: { $nin: await inactiveUserIds() }, ...listed })
    .populate('createdBy', 'username fullName profilePicture')
    .sort({ createdAt: -1 })
    .skip(offset)
    .limit(limit);
};

export async function updateSessionCover(user, sessionId, coverImageUrl) {
  const session = await Session.findOne({ _id: sessionId, isDeleted: false }).exec();
  if (!session) throw new Error('Oda bulunamadı.');
  if (String(session.createdBy) !== String(user._id) && user.role !== 'ADMIN') throw new Error('Yalnızca kendi odanızın kapağını değiştirebilirsiniz.');
  return Session.findOneAndUpdate({ _id: sessionId, isDeleted: false }, { $set: { coverImageUrl: normalizeSessionCover(coverImageUrl) } }, { returnDocument: 'after', runValidators: true })
    .populate('createdBy', 'username fullName profilePicture').exec();
}

// enforceFollowers: false only resolves a public link; the room content still checks followers.
export const getSessionById = async (sessionId, userId, { enforceFollowers = true } = {}) => {
  const session = await Session.findOne({ _id: sessionId, isDeleted: false, createdBy: { $nin: await inactiveUserIds() } })
    .populate('createdBy', 'username fullName profilePicture');

  if (!session) return null;

  // FOLLOWERS_ONLY kontrolü — ÖNEMLİ: koşul artık "&& userId" DEĞİL.
  // Eskiden bu kontrol sadece userId varsa çalışıyordu; misafir (userId
  // undefined) geldiğinde blok hiç çalışmıyor ve takipçilere özel bir
  // oturum, girişsiz herkese tamamen açık kalıyordu. Şimdi misafir
  // isteği de bu bloğa giriyor ve aşağıdaki "giriş yapın" hatasıyla
  // engelleniyor — davranış artık tutarlı.
  if (session.type === 'FOLLOWERS_ONLY' && enforceFollowers) {
    if (!userId) throw await followersOnlyError(session, userId);
    if (!isSessionManager(session, userId)) {
      const creator = await User.findById(session.createdBy._id).select('followers');
      const isFollower = creator?.followers
        ?.map(id => id.toString())
        .includes(userId.toString());
      if (!isFollower) throw await followersOnlyError(session, userId);
    }
  }

  return session;
};

export const closeSession = async (sessionId, userId) => {
  const session = await Session.findOne({ _id: sessionId, isDeleted: false, createdBy: { $nin: await inactiveUserIds() } });
  if (!session) throw new Error('Oda bulunamadı.');
  if (session.createdBy.toString() !== userId.toString()) {
    throw new Error('Odayı yalnızca açan kişi kapatabilir.');
  }
  session.isActive = false;
  session.closedAt = new Date();
  await session.save();
  return true;
};

// --- SESSION ENTRY ---

export const addSessionEntry = async (userId, sessionId, content, accessCode = null, context, { maskPersonalInfo } = {}) => {
  const session = await Session.findOne({ _id: sessionId, isDeleted: false, createdBy: { $nin: await inactiveUserIds() } });
  if (!session) throw new Error('Oda bulunamadı.');
  if (!session.isActive) throw new Error('Bu oda kapatılmış.');

  // PRIVATE tipinde accessCode ile doğrulama
  if (session.type === 'PRIVATE' && !isSessionManager(session, userId)) {
    if (!accessCode) throw new Error('Erişim kodu gereklidir.');
    const isValid = await validSessionCode(session, accessCode, userId, context);
    if (!isValid) throw new Error('Erişim kodu hatalı.');
  } else if (session.type !== 'PRIVATE') {
    await checkAccess(session, userId);
  }

  const check = session.type === 'OPEN' ? moderate('SESSION_ENTRY', { content: content.trim() }, { maskPersonalInfo }) : null;
  const entry = new SessionEntry({
    sessionId,
    userId,
    content: check ? check.values.content : content.trim(),
    ...check?.state,
  });
  await check?.record(entry, { authorId: userId });
  await entry.save();
  if (!check?.held) await ScoreService.onSessionEntryAdded(userId, entry._id);

  // participantCount: bu kullanıcı daha önce hiç yazmadıysa artır
  const previousEntry = await SessionEntry.findOne({
    sessionId,
    userId,
    isDeleted: false,
    _id: { $ne: entry._id },
  });
  if (!previousEntry) {
    await Session.findByIdAndUpdate(sessionId, {
      $inc: { participantCount: 1 },
    });
  }

  if (check?.held) return populateEntry(SessionEntry.findById(entry._id));

  const mentioned = await mentionSession(userId, session, entry.content, entry._id);
  const recipients = new Set([String(session.createdBy), ...(await SessionEntry.distinct('userId', { sessionId, isDeleted: false })).map(String)]);
  for (const recipientId of mentioned) recipients.delete(recipientId);
  for (const recipientId of recipients) {
    await notifyUser(recipientId, 'sessionReply', { type: 'SESSION_REPLY', title: 'Odaya yeni bir ileti eklendi', message: session.title + ' odasında yeni bir ileti var.', icon: '💬', meta: { sessionId, entryId: String(entry._id) } }, userId);
  }
  const populated = await populateEntry(SessionEntry.findById(entry._id));

  pubsub.publish(NEW_SESSION_ENTRY, {
    onNewSessionEntry: populated,
    sessionId: sessionId.toString(),
  });

  return populated;
};

export const getSessionEntries = async (sessionId, limit, offset, userId, accessCode, context) => {
  return readSessionEntries(sessionId, limit, offset, userId, accessCode, context);
};

export async function getSessionEntry(sessionId, entryId, userId, accessCode, context) {
  await requireSessionRead(sessionId, userId, accessCode, context);
  return populateEntry(SessionEntry.findOne({ _id: entryId, sessionId, isDeleted: false, ...heldFilter(userId), userId: { $nin: await inactiveUserIds() } }));
}

export async function requireSessionRead(sessionId, userId, accessCode, context) {
  const session = await getSessionById(sessionId, userId);
  if (!session) throw new Error('Oda bulunamadı.');
  if (session.type === 'PRIVATE' && !isSessionManager(session, userId)) {
    if (!await validSessionCode(session, accessCode, userId, context)) throw new Error('Özel oda için geçerli erişim kodu gereklidir.');
  }
  return session;
}

export const readSessionEntries = async (sessionId, limit = 30, offset = 0, userId, accessCode, context) => {
  await requireSessionRead(sessionId, userId, accessCode, context);
  const session = await Session.findOne({ _id: sessionId, isDeleted: false, createdBy: { $nin: await inactiveUserIds() } });
  if (!session) throw new Error('Oda bulunamadı.');

  // FOLLOWERS_ONLY kontrolü — getSessionById'deki aynı düzeltme burada da
  // uygulandı: artık "&& userId" değil, misafir istekleri de bu bloğa girip
  // engelleniyor.
  if (session.type === 'FOLLOWERS_ONLY') {
    if (!userId) throw await followersOnlyError(session, userId);
    if (!isSessionManager(session, userId)) {
      const creator = await User.findById(session.createdBy).select('followers');
      const isFollower = creator?.followers
        ?.map(id => id.toString())
        .includes(userId.toString());
      if (!isFollower) throw await followersOnlyError(session, userId);
    }
  }

  return populateEntry(
    SessionEntry.find({ sessionId, isDeleted: false, ...heldFilter(userId), userId: { $nin: await inactiveUserIds() } })
      .sort({ createdAt: 1 })
      .skip(offset)
      .limit(limit)
  );
};

// SOFT DELETE — daha önce SessionEntry.findByIdAndDelete ile hard-delete yapıyordu
export const deleteSessionEntry = async (entryId, userId) => {
  const entry = await SessionEntry.findOne({ _id: entryId, isDeleted: false });
  if (!entry) throw new Error('Yazı bulunamadı.');
  const sessionId = entry.sessionId, ownerId = entry.userId;
  if (String(ownerId) !== String(userId)) {
    const room = await Session.findOne({ _id: sessionId, isDeleted: false }).select('createdBy coHostIds');
    // The people who run a room take texts out of it; a co-host does not touch what the owner wrote.
    if (!room || !isSessionManager(room, userId) || String(room.createdBy) === String(ownerId)) throw new Error('Sadece kendi yazılarınızı silebilirsiniz.');
    entry.removedBy = userId;
  }

  entry.isDeleted = true;
  entry.deletedAt = new Date();
  await entry.save();

  // Yazının sahibinin bu oturumda başka (silinmemiş) yazısı kaldı mı?
  const remainingEntry = await SessionEntry.findOne({ sessionId, userId: ownerId, isDeleted: false });
  if (!remainingEntry) {
    await Session.findByIdAndUpdate(sessionId, {
      $inc: { participantCount: -1 },
    });
  }

  return true;
};

export const toggleSessionEntryLike = async (entryId, userId, accessCode, context) => {
  const entry = await SessionEntry.findOne({ _id: entryId, isDeleted: false, ...heldFilter(userId) });
  if (!entry) throw new Error('Yazı bulunamadı.');
  await requireSessionRead(entry.sessionId, userId, accessCode, context);

  const alreadyLiked = entry.likedBy
    .map(id => id.toString())
    .includes(userId.toString());

  alreadyLiked
    ? entry.likedBy.pull(userId)
    : entry.likedBy.push(userId);

  await entry.save();

  return populateEntry(SessionEntry.findById(entryId));
};

export const verifySessionAccessCode = async (sessionId, accessCode, context) => {
  const session = await Session.findOne({ _id: sessionId, isDeleted: false, createdBy: { $nin: await inactiveUserIds() } });

  if (!session) throw new Error('Oda bulunamadı.');
  if (session.type !== 'PRIVATE' || isSessionManager(session, context?.user?._id)) return true;
  if (!session.accessCode) return false;
  return validSessionCode(session, accessCode, context?.user?._id, context);
};

// --- HESAP SİLME CASCADE'İ İÇİN YARDIMCI FONKSİYONLAR ---
// userService.js -> deleteAccountCompletely() tarafından çağrılır.

export const softDeleteSessionsByUserId = async (userId) => {
  await Session.updateMany(
    { createdBy: userId, isDeleted: false },
    { isDeleted: true, deletedAt: new Date(), isActive: false }
  );
};

export const softDeleteSessionEntriesByUserId = async (userId) => {
  await SessionEntry.updateMany(
    { userId, isDeleted: false },
    { isDeleted: true, deletedAt: new Date() }
  );
};
