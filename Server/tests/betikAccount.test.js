import { jest } from '@jest/globals';
import bcrypt from 'bcryptjs';
import { graphql } from 'graphql';
import { OAuth2Client } from 'google-auth-library';
import schema from '../src/graphql/schema.js';
import { connect, clearDatabase, closeDatabase } from './db.js';
import User from '../src/models/user.js';
import Book from '../src/models/book.js';
import Message from '../src/models/message.js';
import Verification from '../src/models/verification.js';
import { ensureBetikAccount, welcomeText } from '../src/services/betikAccountService.js';
import * as messages from '../src/services/messageService.js';
import * as users from '../src/services/userService.js';

jest.setTimeout(60000);
const previous = Object.fromEntries(['JWT_SECRET', 'CLIENT_URL', 'GOOGLE_CLIENT_ID'].map(key => [key, process.env[key]]));
const password = 'Synthetic!1234', email = 'ayse@example.test';
beforeAll(async () => {
  Object.assign(process.env, { JWT_SECRET: 'betik-account-tests-only-signing-secret', CLIENT_URL: 'https://betik.example', GOOGLE_CLIENT_ID: 'synthetic-google-client' });
  await connect();
  await User.init();
});
afterEach(async () => { jest.restoreAllMocks(); await clearDatabase(); });
afterAll(async () => {
  for (const [key, value] of Object.entries(previous)) if (value === undefined) delete process.env[key]; else process.env[key] = value;
  await closeDatabase();
});
const run = (source, user, variableValues = {}) => graphql({ schema, source, variableValues, contextValue: { user, User, Book } });
const register = async (options = { startSession: true }) => {
  await Verification.create({ email, code: await bcrypt.hash('123456', 4) });
  await users.registerUser({ username: 'ayse', fullName: 'Ayşe Nur Yılmaz', email, password, birthDate: '1990-05-20', code: '123456' }, options);
  return User.findOne({ email });
};

test('the account is created once, also when two servers start together', async () => {
  const [first, second] = await Promise.all([ensureBetikAccount(), ensureBetikAccount()]);
  expect(first.id).toBe(second.id);
  expect(first).toMatchObject({ username: 'Betik', email: 'admin@betik.digital', role: 'USER', profilePicture: 'https://betik.example/images/logo/betik-profil.png' });
  expect(await User.countDocuments()).toBe(1);
});

test('admin rights on the account are removed on the next start', async () => {
  const betik = await ensureBetikAccount();
  await User.updateOne({ _id: betik._id }, { role: 'ADMIN' });
  const other = await User.create({ username: 'yonetici', fullName: 'Admin', email: 'boss@example.test', password: 'hash', role: 'ADMIN' });
  expect(await ensureBetikAccount()).toMatchObject({ id: betik.id, role: 'USER' });
  expect((await User.findById(other._id)).role).toBe('ADMIN');
});

test('an existing account with the same name is never taken over', async () => {
  await User.create({ username: 'BETİK', fullName: 'Someone', email: 'someone@example.test', password: 'hash' });
  await expect(ensureBetikAccount()).rejects.toThrow('kullanımda');
  expect(await User.countDocuments({ isOfficial: true })).toBe(0);
});

test('a new member gets one unread welcome with their first name; later logins send nothing', async () => {
  const user = await register();
  await users.loginUser(email, password);
  const sent = await Message.find();
  expect(sent).toHaveLength(1);
  expect(sent[0].content).toBe(welcomeText(user));
  expect(sent[0].content).toMatch(/^Merhaba Ayşe,/);
  const result = await run('{getConversations{unreadCount canReply participants{username}}}', user);
  expect(result.errors).toBeUndefined();
  expect(result.data.getConversations).toMatchObject([{ unreadCount: 1, canReply: false }]);
});

test('a first Google sign-in gets the welcome once', async () => {
  jest.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockResolvedValue({ getPayload: () => ({ sub: 'subject', email: 'can@gmail.com', name: 'Can Demir', email_verified: true }) });
  const { registrationToken } = await users.authenticateWithGoogleCredential('synthetic');
  expect(await Message.countDocuments()).toBe(0);
  await users.completeGoogleRegistration({ registrationToken, birthDate: '1990-05-20' });
  await users.authenticateWithGoogleCredential('synthetic');
  const sent = await Message.find();
  expect(sent).toHaveLength(1);
  expect(sent[0].content).toMatch(/^Merhaba Can,/);
});

test('existing members get no welcome when they log in', async () => {
  await User.create({ username: 'old', fullName: 'Old Member', email, password: await bcrypt.hash(password, 4) });
  await users.loginUser(email, password);
  expect(await Message.countDocuments()).toBe(0);
});

test('a failed welcome does not break sign-up and is retried on the next login', async () => {
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  const save = jest.spyOn(Message.prototype, 'save').mockRejectedValueOnce(new Error('unavailable'));
  const user = await register();
  expect(user.welcomePending).toBe(true);
  expect(log).toHaveBeenCalledWith('BETIK_WELCOME_FAILED');
  save.mockRestore();
  await users.loginUser(email, password);
  expect(await Message.countDocuments()).toBe(1);
});

test('nobody can write to the account, even if its message setting is opened', async () => {
  const user = await register();
  const betik = await ensureBetikAccount();
  await User.updateOne({ _id: betik._id }, { 'privacySettings.allowMessages': 'everyone' });
  await User.updateOne({ _id: user._id }, { following: [betik._id] });
  const [conversation] = await messages.getUserConversations(user._id);
  await expect(messages.sendMessage(user._id, { conversationId: conversation.id, content: 'Selam' })).rejects.toThrow('mesaj almıyor');
  await expect(messages.getOrCreateConversation(user._id, betik._id)).rejects.toThrow('mesaj almıyor');
  expect(await messages.getMessageRecipients(user._id)).toEqual([]);
  expect(await Message.countDocuments()).toBe(1);
  expect((await run('{getConversations{canReply}}', betik)).data.getConversations).toEqual([{ canReply: true }]);
});
