// Six digit codes that prove an address belongs to the person: sign-up and a changed e-mail address.
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import Verification from '../models/verification.js';
import transporter from '../config/smtp.js';

const CODE_MS = 10 * 60000;
const MAX_ATTEMPTS = 5;
const tokenHash = value => crypto.createHash('sha256').update(value).digest('hex');
const invalid = () => new Error('Geçersiz veya süresi dolmuş doğrulama kodu.');

/** Sends a new code. When it cannot be delivered, a code already in the inbox stays valid. */
export async function sendEmailCode(email, message) {
  const code = crypto.randomInt(0, 1000000).toString().padStart(6, '0'), codeHash = await bcrypt.hash(code, 10);
  const previous = await Verification.findOneAndUpdate({ email }, { code: codeHash, attempts: 0, createdAt: Date.now() }, { upsert: true, returnDocument: 'before' });
  try {
    await transporter.sendMail({ from: { name: 'Betik', address: process.env.EMAIL_USER }, to: email, ...message(code) });
  } catch (error) {
    try {
      const filter = { email, code: codeHash };
      if (previous) await Verification.updateOne(filter, { $set: { code: previous.code, attempts: previous.attempts || 0, createdAt: previous.createdAt } });
      else await Verification.deleteOne(filter);
    } catch { console.error('SECURITY_REGISTRATION_CODE_ROLLBACK_FAILED'); }
    throw error;
  }
}

/** Uses the code up, or throws. */
export async function consumeEmailCode(email, code) {
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) throw invalid();
  const verification = await Verification.findOneAndUpdate({ email, createdAt: { $gt: new Date(Date.now() - CODE_MS) }, $or: [{ attempts: { $lt: MAX_ATTEMPTS } }, { attempts: { $exists: false } }] }, { $inc: { attempts: 1 } }, { returnDocument: 'after' });
  // Legacy unexpired codes remain usable during rollout, with the same attempt cap.
  const valid = verification && (verification.code.startsWith('$2') ? await bcrypt.compare(code, verification.code) : [code, tokenHash(code)].includes(verification.code));
  if (!valid) throw invalid();
  const consumed = await Verification.deleteOne({ _id: verification._id, code: verification.code, attempts: verification.attempts });
  if (!consumed.deletedCount) throw invalid();
}
