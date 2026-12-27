// Student price: a code sent to an edu.tr address, valid for a year, one address for one account.
import { createHmac, randomInt } from 'node:crypto';
import bcrypt from 'bcryptjs';
import StudentVerification from '../models/studentVerification.js';
import transporter from '../config/smtp.js';
import { codeEmail } from '../emails/templates.js';
import { actor, fail } from '../utils/serviceGuards.js';

const CODE_MS = 10 * 60000;
const MAX_ATTEMPTS = 5;
const YEAR_MS = 365 * 86400000;
const TAKEN = 'Bu okul adresi başka bir hesapta kullanılıyor.';

/** Same mailbox, same hash: letter case and "+etiket" do not make a second student. */
function schoolAddress(value) {
  const address = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (address.length > 254 || !/^[a-z0-9._%+-]+@(?:[a-z0-9-]+\.)+edu\.tr$/.test(address)) throw fail('edu.tr ile biten okul e-posta adresini gir.');
  return address;
}
const hashOf = address => createHmac('sha256', process.env.JWT_SECRET).update(`student:${address.replace(/\+[^@]*@/, '@')}`).digest('hex');
const status = (record, now) => ({ verified: Boolean(record?.verifiedAt && record.expiresAt > now), expiresAt: record?.verifiedAt ? record.expiresAt : null });
const usedElsewhere = (emailHash, userId, now) => StudentVerification.exists({ emailHash, userId: { $ne: userId }, verifiedAt: { $ne: null }, expiresAt: { $gt: now } });

export async function studentStatus(context, { now = new Date() } = {}) {
  const user = await actor(context);
  return status(await StudentVerification.findOne({ userId: user._id }), now);
}

export async function requestStudentCode(context, schoolEmail, { now = new Date() } = {}) {
  await StudentVerification.init();
  const user = await actor(context), address = schoolAddress(schoolEmail), emailHash = hashOf(address);
  if (await usedElsewhere(emailHash, user._id, now)) throw fail(TAKEN, 'CONFLICT');
  const code = String(randomInt(0, 1000000)).padStart(6, '0');
  // A valid verification stays until a new one is confirmed.
  await StudentVerification.findOneAndUpdate({ userId: user._id }, { $set: { pendingHash: emailHash, codeHash: await bcrypt.hash(code, 10), codeExpiresAt: new Date(now.getTime() + CODE_MS), attempts: 0 } }, { upsert: true, returnDocument: 'after' });
  try {
    const delivery = await transporter.sendMail({ from: { name: 'Betik', address: process.env.EMAIL_USER }, to: address, ...codeEmail({ code, purpose: 'STUDENT' }) });
    if (!delivery.accepted?.length) throw new Error('not accepted');
  } catch { await StudentVerification.updateOne({ userId: user._id }, { $unset: { codeHash: 1, codeExpiresAt: 1 } }); throw fail('E-posta şu anda gönderilemiyor. Lütfen biraz sonra tekrar deneyin.', 'EMAIL_UNAVAILABLE'); }
  return true;
}

export async function confirmStudentCode(context, code, { now = new Date() } = {}) {
  const user = await actor(context), wrong = () => fail('Kod geçersiz ya da süresi dolmuş.');
  if (!/^\d{6}$/.test(code || '')) throw wrong();
  // The attempt is counted before the code is compared, so parallel guesses cannot get extra tries.
  const record = await StudentVerification.findOneAndUpdate({ userId: user._id, codeHash: { $type: 'string' }, codeExpiresAt: { $gt: now }, attempts: { $lt: MAX_ATTEMPTS } }, { $inc: { attempts: 1 } }, { returnDocument: 'after' });
  if (!record || !await bcrypt.compare(code, record.codeHash)) throw wrong();
  if (await usedElsewhere(record.pendingHash, user._id, now)) throw fail(TAKEN, 'CONFLICT');
  // A verification that has run out must not keep the address from its owner's new account.
  await StudentVerification.deleteMany({ emailHash: record.pendingHash, userId: { $ne: user._id }, expiresAt: { $lte: now } });
  try {
    const saved = await StudentVerification.findOneAndUpdate({ _id: record._id, codeHash: record.codeHash }, { $set: { emailHash: record.pendingHash, verifiedAt: now, expiresAt: new Date(now.getTime() + YEAR_MS) }, $unset: { pendingHash: 1, codeHash: 1, codeExpiresAt: 1 } }, { returnDocument: 'after' });
    if (!saved) throw wrong();
    return status(saved, now);
  } catch (error) { if (error.code === 11000) throw fail(TAKEN, 'CONFLICT'); throw error; }
}
