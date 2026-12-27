// src/models/user.js
import mongoose from 'mongoose';
import { usernameKey } from '../utils/usernamePolicy.js';
import { CONTACT_KINDS, CONTACT_VISIBILITIES } from '../utils/contactDetails.js';

const PrivacySettingsSchema = new mongoose.Schema({
  isProfilePublic:     { type: Boolean, default: true },
  isLibraryPublic:     { type: Boolean, default: true },
  isFollowListPublic:  { type: Boolean, default: true },
  allowMessages:       { type: String, enum: ['everyone', 'followers', 'none'], default: 'everyone' },
  showInSearchEngines: { type: Boolean, default: true },
  // Lets the author of a book see who reads it; off keeps the reader counted but anonymous.
  authorCanSeeReading: { type: Boolean, default: true },
  showFriendHighlights: { type: Boolean, default: true },
}, { _id: false });

const NotificationSettingsSchema = new mongoose.Schema({
  newFollower:      { type: Boolean, default: true },
  mentionInSession: { type: Boolean, default: true },
  mentionInComment: { type: Boolean, default: true },
  bookComment:      { type: Boolean, default: true },
  bookLike:         { type: Boolean, default: true },
  quoteLike:        { type: Boolean, default: true },
  sessionReply:     { type: Boolean, default: true },
  publishingOffer:  { type: Boolean, default: true },
  offerUpdate:      { type: Boolean, default: true },
  emailDigest:      { type: Boolean, default: false },
  emailOffers:      { type: Boolean, default: true },
  emailWeeklyReport: { type: Boolean, default: true },
  emailMarketing:   { type: Boolean, default: false },
}, { _id: false });

const AuthorSettingsSchema = new mongoose.Schema({
  defaultLanguage:   { type: String, default: 'tr' },
  publishingVisible: { type: Boolean, default: true },
  copyrightNote:     { type: String, default: '', maxlength: 300 },
  weeklyWordGoal:    { type: Number, default: null, min: 0 },
  preferredGenres:   [{ type: String }],
}, { _id: false });

const SessionCreationAccessSchema = new mongoose.Schema({
  status: { type: String, enum: ['NONE', 'PENDING', 'APPROVED', 'REJECTED'], default: 'NONE' },
  reason: { type: String, default: '', maxlength: 1000 },
  requestedAt: { type: Date, default: null },
  reviewedAt: { type: Date, default: null },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  reviewNote: { type: String, default: '', maxlength: 500 },
  revision: { type: Number, default: 0, min: 0 },
  // Set by an administrator: this member opens no room, whatever package they have.
  closedAt: { type: Date, default: null },
}, { _id: false });

// Optional phone number and social accounts; each entry carries its own audience.
const ContactDetailSchema = new mongoose.Schema({
  kind:       { type: String, enum: CONTACT_KINDS, required: true },
  value:      { type: String, required: true, maxlength: 300 },
  visibility: { type: String, enum: CONTACT_VISIBILITIES, default: 'NOBODY' },
}, { _id: false });

const User = new mongoose.Schema({
  username:       { type: String, required: true, unique: true },
  // Case- and Turkish-letter-insensitive uniqueness key (usernamePolicy.usernameKey). Set when a name is
  // created or changed; legacy accounts get it from the backfill script, which reports collisions.
  usernameKey:    { type: String },
  usernameChangedAt: { type: Date, default: null },
  fullName:       { type: String, required: true },
  email:          { type: String, required: true, unique: true },
  password:       { type: String, required: true },
  bio:            { type: String, default: '' },
  profilePicture: { type: String, default: '' },
  website:        { type: String, default: '' },
  contactDetails: { type: [ContactDetailSchema], default: [] },
  role:           { type: String, enum: ['USER', 'PUBLISHER', 'ADMIN'], default: 'USER' },
  isVerified:     { type: Boolean, default: false },
  isActive:       { type: Boolean, default: true },
  authVersion:    { type: Number, default: 0 },
  // The site's own account (betikAccountService): it writes to members, nobody can write to it.
  isOfficial:     { type: Boolean, default: false },
  // Set only on new sign-ups, until the welcome message is sent.
  welcomePending: { type: Boolean, default: false },
  loginBlocked:   { type: Boolean, default: false },
  googleSubject:  { type: String },

  // Private (birthDateService): a plain calendar day, YYYY-MM-DD, so no time zone can shift it.
  // DEFAULT marks accounts that got 1 January 2000 because nobody had asked them yet.
  birthDate:       { type: String, match: /^\d{4}-\d{2}-\d{2}$/ },
  birthDateSource: { type: String, enum: ['DEFAULT', 'USER'] },
  birthDateCorrectedAt: { type: Date, default: null },
  personalRecommendations: { type: Boolean, default: false },
  // Hides what others see of the package: the frame around the picture and the "Yerli" badge (bundleService).
  bundleBadgeHidden: { type: Boolean, default: false },
  // The look of the reader in the Reader package (readerAppearanceService).
  readerAppearance: { type: new mongoose.Schema({
    background: { type: String, enum: ['PAPER', 'SEPIA', 'GRAY', 'NIGHT'], default: 'PAPER' }, font: { type: String, enum: ['LITERATA', 'COURIER', 'BASKERVILLE', 'INTER'], default: 'LITERATA' },
    spacing: { type: String, enum: ['TIGHT', 'NORMAL', 'WIDE'], default: 'NORMAL' }, width: { type: String, enum: ['NARROW', 'NORMAL', 'WIDE'], default: 'NORMAL' },
  }, { _id: false }) },

  // ── Soft-delete ──────────────────────────────────────────────────
  isDeleted:  { type: Boolean, default: false },
  deletedAt:  { type: Date,    default: null  },

  followers:    [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', default: [] }],
  following:    [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', default: [] }],
  savedBooks:   [{ type: mongoose.Schema.Types.ObjectId, ref: 'Book', default: [] }],
  savedAuthors: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', default: [] }],
  usersBooks:   [{ type: mongoose.Schema.Types.ObjectId, ref: 'Book', default: [] }],
  followedBooks:[{ type: mongoose.Schema.Types.ObjectId, ref: 'Book', default: [] }],

  lastLogin:            { type: Date,   default: Date.now },
  resetPasswordToken:   { type: String, default: null },
  resetPasswordExpires: { type: Date,   default: null },
  sessionCreationAccess: { type: SessionCreationAccessSchema, default: () => ({}) },

  privacySettings:      { type: PrivacySettingsSchema,      default: () => ({}) },
  notificationSettings: { type: NotificationSettingsSchema, default: () => ({}) },
  authorSettings:       { type: AuthorSettingsSchema,       default: () => ({}) },

}, { timestamps: true });

User.index({ isDeleted: 1 });
User.index({ usernameKey: 1 }, { unique: true, partialFilterExpression: { usernameKey: { $type: 'string' } } });

// Only new or changed names get a key here, so saving an unrelated field of a legacy account whose
// key would collide with another legacy account never fails.
User.pre('validate', function setUsernameKey() {
  if (this.isNew || this.isModified('username')) this.usernameKey = usernameKey(this.username);
});
User.index({ 'sessionCreationAccess.status': 1, 'sessionCreationAccess.requestedAt': -1, _id: -1 });

export default mongoose.model('User', User);
