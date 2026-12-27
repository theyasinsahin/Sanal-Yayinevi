// src/graphql/resolvers/session.js
import * as SessionService from '../../services/sessionService.js';
import * as allowance from '../../services/sessionAllowanceService.js';
import * as hosts from '../../services/sessionHostService.js';
import * as events from '../../services/sessionEventService.js';
import { withFilter } from 'graphql-subscriptions';
import { pubsub } from '../../config/pubsub.js';
import { underReview } from '../../utils/moderationVisibility.js';
import { isSessionManager, isSessionOwner } from '../../utils/sessionManagers.js';
import { sessionCover } from '../../utils/sessionCover.js';

const NEW_SESSION_ENTRY = 'NEW_SESSION_ENTRY';

// Session dökümanını serialize et
const serializeSession = (session) => {
  if (!session) return null;
  const obj = typeof session.toObject === 'function' ? session.toObject() : session;

  return {
    ...obj,
    id: obj._id?.toString(),
    createdBy: obj.createdBy
      ? { ...obj.createdBy, id: obj.createdBy._id?.toString() }
      : null,
    createdAt: obj.createdAt
      ? new Date(obj.createdAt).toISOString()
      : new Date().toISOString(),
    updatedAt: obj.updatedAt
      ? new Date(obj.updatedAt).toISOString()
      : new Date().toISOString(),
  };
};

// SessionEntry dökümanını serialize et
const serializeEntry = (entry) => {
  if (!entry) return null;
  const obj = typeof entry.toObject === 'function' ? entry.toObject() : entry;

  return {
    ...obj,
    id: obj._id?.toString(),
    sessionId: obj.sessionId?.toString(),
    user: obj.userId
      ? { ...obj.userId, id: obj.userId._id?.toString() }
      : null,
    likedBy: (obj.likedBy ?? []).map(id => id.toString()),
    likeCount: (obj.likedBy ?? []).length,
    createdAt: obj.createdAt
      ? new Date(obj.createdAt).toISOString()
      : new Date().toISOString(),
  };
};

export default {
  Query: {
    sessionAllowance: (_, __, context) => allowance.sessionAllowance(context),
    sessionStats: (_, args, context) => hosts.sessionStats(context, args),
    sessionArchive: (_, args, context) => hosts.sessionArchive(context, args),
    sessionEvents: (_, args, context) => events.sessionEvents(context, args),
    upcomingSessionEvents: (_, args, context) => events.upcomingSessionEvents(context, args),
    sessionNotes: (_, args, context) => events.sessionNotes(context, args),
    getSessionEntry: async (_, { sessionId, entryId, accessCode }, context) => serializeEntry(
      await SessionService.getSessionEntry(sessionId, entryId, context.user?._id, accessCode, context)
    ),
    // Oturum listesi — girişsiz de görülebilir. Sadece yazı ekleme
    // (addSessionEntry) ve oturum açma (createSession) gibi Mutation'lar
    // giriş gerektiriyor, aşağıda değişmedi.
    getSessions: async (_, { limit = 20, offset = 0 }, { user }) => {
      const sessions = await SessionService.getSessions(limit, offset, user?._id);
      return sessions.map(serializeSession);
    },

    // Tek oturum detayı — girişsiz de görülebilir. user artık opsiyonel;
    // context'te user yoksa undefined geçilir, servis bunu misafir
    // olarak ele alır (FOLLOWERS_ONLY kontrolü servis tarafında yapılıyor).
    getSession: async (_, { sessionId }, { user }) => {
      const session = await SessionService.getSessionById(sessionId, user?._id);
      return serializeSession(session);
    },

    // Oturumdaki yazılar — girişsiz de görülebilir.
    getSessionEntries: async (_, { sessionId, limit = 30, offset = 0, accessCode }, context) => {
      const entries = await SessionService.getSessionEntries(sessionId, limit, offset, context.user?._id, accessCode, context);
      return entries.map(serializeEntry);
    },

    // PRIVATE oturuma erişim kodu doğrulama — bunu da girişsiz kullanıcı
    // yapabilmeli (özel bir oturuma koduyla girmek için üye olması şart değil).
    verifySessionAccessCode: async (_, { sessionId, accessCode }, context) => {
      return SessionService.verifySessionAccessCode(sessionId, accessCode, context);
    },
  },

  Mutation: {
    updateSessionPage: (_, args, context) => hosts.updateSessionPage(context, args),
    setSessionCoHosts: (_, args, context) => hosts.setSessionCoHosts(context, args),
    leaveSessionCoHosts: (_, args, context) => hosts.leaveSessionCoHosts(context, args),
    scheduleSessionEvent: (_, args, context) => events.scheduleSessionEvent(context, args),
    cancelSessionEvent: (_, args, context) => events.cancelSessionEvent(context, args),
    setSessionEventReminder: (_, args, context) => events.setSessionEventReminder(context, args),
    saveSessionNote: (_, args, context) => events.saveSessionNote(context, args),
    deleteSessionNote: (_, args, context) => events.deleteSessionNote(context, args),
    updateSessionCover: async (_, { sessionId, coverImageUrl }, { user }) => {
      if (!user) throw new Error('Giriş yapmalısınız.');
      return serializeSession(await SessionService.updateSessionCover(user, sessionId, coverImageUrl));
    },
    // --- Aşağıdaki tüm Mutation'lar giriş gerektirmeye devam ediyor ---
    createSession: async (_, { input }, context) => {
      if (!context.user) throw new Error('Giriş yapmalısınız.');
      const session = await (input.purpose === 'BETA' ? SessionService.createBetaRoom(context, input) : SessionService.createSession(context.user._id, input));
      return serializeSession(session);
    },

    addSessionEntry: async (_, { sessionId, content, accessCode, maskPersonalInfo }, context) => {
      const { user } = context;
      if (!user) throw new Error('Giriş yapmalısınız.');
      const entry = await SessionService.addSessionEntry(
        user._id,
        sessionId,
        content,
        accessCode ?? null, context, { maskPersonalInfo }
      );
      return serializeEntry(entry);
    },

    deleteSessionEntry: async (_, { entryId }, { user }) => {
      if (!user) throw new Error('Giriş yapmalısınız.');
      return SessionService.deleteSessionEntry(entryId, user._id);
    },

    toggleSessionEntryLike: async (_, { entryId, accessCode }, context) => {
      const { user } = context;
      if (!user) throw new Error('Giriş yapmalısınız.');
      const entry = await SessionService.toggleSessionEntryLike(entryId, user._id, accessCode, context);
      return serializeEntry(entry);
    },

    closeSession: async (_, { sessionId }, { user }) => {
      if (!user) throw new Error('Giriş yapmalısınız.');
      return SessionService.closeSession(sessionId, user._id);
    },
  },

  Subscription: {
    onNewSessionEntry: {
      subscribe: withFilter(
        async (_, { sessionId, accessCode }, context) => {
          await SessionService.requireSessionRead(sessionId, context.user?._id, accessCode, context);
          return pubsub.asyncIterableIterator(NEW_SESSION_ENTRY);
        },
        async (payload, variables, context) => {
          const { user, User, authExpiresAt } = context;
          if (payload.sessionId !== variables.sessionId) return false;
          if (authExpiresAt && authExpiresAt <= Date.now()) return false;
          if (user) {
            const active = await User.findOne({ _id: user._id, isActive: { $ne: false }, isDeleted: false });
            if (!active || (active.authVersion ?? 0) !== (user.authVersion ?? 0)) return false;
          }
          try { await SessionService.requireSessionRead(variables.sessionId, user?._id, variables.accessCode, context); return true; }
          catch { return false; }
        }
      ),
      resolve: (payload) => serializeEntry(payload.onNewSessionEntry),
    },
  },

  // Field resolver — Session.createdBy populate edilmemişse DB'den çek
  Session: {
    coverImageUrl: sessionCover,
    purpose: parent => parent.purpose || 'ROOM',
    id: (parent) => parent._id?.toString() ?? parent.id,

    rules: parent => parent.rules || '',
    viewerRole: (parent, _, { user }) => !user ? null : isSessionOwner(parent, user._id) ? 'OWNER' : isSessionManager(parent, user._id) ? 'COHOST' : null,
    coHosts: async (parent, _, { User }) => {
      if (!parent.coHostIds?.length) return [];
      const people = await User.find({ _id: { $in: parent.coHostIds }, isDeleted: false, isActive: { $ne: false } }).select('username fullName profilePicture');
      return parent.coHostIds.map(id => people.find(person => person.id === String(id))).filter(Boolean);
    },

    createdBy: async (parent, _, { User }) => {
      const creator = parent.createdBy;
      if (!creator) return null;
      if (typeof creator === 'object' && creator.username) return creator;
      const id = creator._id ?? creator;
      return User.findById(id).exec();
    },

    // Lets the room list warn before opening a followers-only room. Follow relations are written
    // to both users in one transaction, so the viewer's own following list is authoritative.
    viewerCanEnter: (parent, _, { user }) => {
      if (parent.type !== 'FOLLOWERS_ONLY') return true;
      if (!user) return false;
      if (isSessionManager(parent, user._id)) return true;
      const creatorId = String(parent.createdBy?.id ?? parent.createdBy?._id ?? parent.createdBy);
      return (user.following || []).some(id => String(id) === creatorId);
    },

    createdAt: (parent) =>
      parent.createdAt
        ? new Date(parent.createdAt).toISOString()
        : new Date().toISOString(),

    updatedAt: (parent) =>
      parent.updatedAt
        ? new Date(parent.updatedAt).toISOString()
        : new Date().toISOString(),
  },

  // Field resolver — SessionEntry.user populate edilmemişse DB'den çek
  SessionEntry: {
    underReview,
    id: (parent) => parent._id?.toString() ?? parent.id,

    user: async (parent, _, { User }) => {
      // serializeEntry'den gelen user objesi
      if (parent.user && typeof parent.user === 'object' && parent.user.username) {
        return parent.user;
      }
      // populate edilmemiş userId durumu
      const uid = parent.userId ?? parent.user;
      if (!uid) return null;
      const id = uid._id ?? uid;
      return User.findById(id).exec();
    },

    likeCount: (parent) => parent.likedBy?.length ?? 0,

    createdAt: (parent) =>
      parent.createdAt
        ? new Date(parent.createdAt).toISOString()
        : new Date().toISOString(),
  },
};
