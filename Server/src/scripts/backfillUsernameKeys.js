// Gives existing accounts a usernameKey (Ş12) so case- and Turkish-letter-insensitive uniqueness covers
// them too. Usernames are never changed. Accounts whose key collides with another account are skipped
// and reported, so an administrator can decide; their names keep working as before.
//
// Dry run (default, read-only):  USERNAME_BACKFILL_MONGO_URI=... npm run users:username-keys -- --database betik
// Apply:                         ... npm run users:username-keys -- --database betik --apply
// A remote database also needs --allow-remote. The URI is never read from .env by this CLI.
import mongoose from 'mongoose';
import { pathToFileURL } from 'node:url';
import { usernameKey } from '../utils/usernamePolicy.js';

/** Pure planning step, exported for tests: which accounts get which key, and which keys collide. */
export function planUsernameKeys(users) {
  const byKey = new Map();
  for (const user of users) {
    const key = user.usernameKey || usernameKey(user.username);
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(user);
  }
  const updates = [], collisions = [];
  for (const [key, group] of byKey) {
    if (group.length > 1) { collisions.push({ key, accounts: group.map(user => ({ id: String(user._id), username: user.username, hasKey: Boolean(user.usernameKey) })) }); continue; }
    if (!group[0].usernameKey) updates.push({ id: group[0]._id, key });
  }
  return { updates, collisions };
}

function parseArgs(args) {
  const values = new Map(), switches = new Set();
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--database' && args[i + 1] && !args[i + 1].startsWith('--')) values.set(args[i], args[++i]);
    else if (['--apply', '--allow-remote'].includes(args[i])) switches.add(args[i]);
    else throw new Error(`Geçersiz seçenek: ${args[i]}`);
  }
  return { values, switches };
}

async function run() {
  const { values, switches } = parseArgs(process.argv.slice(2));
  const uri = process.env.USERNAME_BACKFILL_MONGO_URI, database = values.get('--database');
  if (!uri || !/^[\w-]+$/u.test(database || '')) throw new Error('Açık USERNAME_BACKFILL_MONGO_URI ve --database gerekli.');
  const authority = uri.match(/^mongodb(?:\+srv)?:\/\/([^/?]+)/u)?.[1]?.split('@').at(-1);
  if (!authority) throw new Error('Geçersiz MongoDB bağlantısı.');
  const local = authority.split(',').every(host => /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/iu.test(host));
  if (!local && !switches.has('--allow-remote')) throw new Error('Uzak bağlantı için --allow-remote gerekli.');
  await mongoose.connect(uri, { dbName: database, autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 10000 });
  try {
    const User = (await import('../models/user.js')).default;
    const users = await User.find({}).select('username usernameKey').lean();
    const { updates, collisions } = planUsernameKeys(users);
    if (switches.has('--apply')) {
      for (let i = 0; i < updates.length; i += 500) {
        await User.bulkWrite(updates.slice(i, i + 500).map(({ id, key }) => ({
          updateOne: { filter: { _id: id, usernameKey: { $exists: false } }, update: { $set: { usernameKey: key } } } })));
      }
      await User.collection.createIndex({ usernameKey: 1 }, { unique: true, partialFilterExpression: { usernameKey: { $type: 'string' } } });
    }
    console.log(JSON.stringify({ mode: switches.has('--apply') ? 'apply' : 'dry-run', accounts: users.length, keysToWrite: updates.length, collisions }, null, 2));
    if (collisions.length) process.exitCode = 2;
  } finally { await mongoose.disconnect(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch(error => { console.error(error.message); process.exit(1); });
}
