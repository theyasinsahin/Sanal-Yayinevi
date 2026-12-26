import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import AiJob from '../../models/aiJob.js';
import { aiFeatureEnabled } from '../../config/aiAndModeration.js';
import { askModel } from './llmClient.js';
import { AiError } from './errors.js';

const MINUTE = 60 * 1000;
// Longer than one request can take; renewed before each request of a long job.
const LEASE = 5 * MINUTE;
const BUDGET_CHECK = 60 * MINUTE;
const MAX_ATTEMPTS = 12;
const JOBS_PER_TICK = 20;
// 1, 2, 4 ... minutes, at most six hours: a provider that is down for a day does not lose the work.
const backoff = attempts => Math.min(2 ** (attempts - 1), 360) * MINUTE;

const handlers = new Map();
/**
 * `run(job, ask)` does the work of one job type and saves its own result. `ask({ prompt, data })` sends one request.
 * It must be safe to run again: after a restart it starts over, and finished requests answer from memory.
 * `collect()`, if given, runs before every round and queues work that has become due.
 */
export function defineAiJob(type, { feature, run, collect }) { handlers.set(type, { feature, run, collect }); }

/** Queues work for content once. Returns the job, new or earlier, or null while the feature is off. */
export async function enqueueAiJob({ type, targetType, targetId, inputHash, runAfter = new Date() }) {
  const handler = handlers.get(type);
  if (!handler) throw new Error(`Unknown AI job type: ${type}`);
  if (!aiFeatureEnabled(handler.feature)) return null;
  await AiJob.init();
  const key = { type, targetId, inputHash };
  try { return await AiJob.findOneAndUpdate(key, { $setOnInsert: { ...key, targetType, runAfter } }, { upsert: true, returnDocument: 'after' }); }
  catch (error) { if (error.code !== 11000) throw error; return AiJob.findOne(key); }
}

function claim(now) {
  // Jobs of a feature that was switched off stay where they are.
  const types = [...handlers].filter(([, handler]) => aiFeatureEnabled(handler.feature)).map(([type]) => type);
  if (!types.length) return null;
  return AiJob.findOneAndUpdate({ type: { $in: types }, $or: [
    { state: { $in: ['PENDING', 'BUDGET_PAUSED'] }, runAfter: { $lte: now } },
    { state: 'RUNNING', leaseUntil: { $lte: now } },
  ] }, { $set: { state: 'RUNNING', leaseId: randomUUID(), leaseUntil: new Date(now.getTime() + LEASE) }, $inc: { attempts: 1 } }, { sort: { runAfter: 1, _id: 1 }, returnDocument: 'after' });
}

async function runJob(job) {
  const mine = { _id: job._id, leaseId: job.leaseId, state: 'RUNNING' };
  const finish = (state, values = {}) => AiJob.updateOne(mine, { $set: { state, lastError: '', ...values }, $unset: { leaseId: 1, leaseUntil: 1 } });
  const { feature, run } = handlers.get(job.type);
  const ask = async request => {
    const { matchedCount } = await AiJob.updateOne(mine, { $set: { leaseUntil: new Date(Date.now() + LEASE) } });
    if (!matchedCount) throw new AiError('LEASE_LOST', 'retry');
    return askModel({ ...request, feature, jobId: job._id });
  };
  try { await run(job, ask); await finish('DONE'); }
  catch (error) {
    const known = error instanceof AiError, code = known ? error.code : 'JOB_ERROR';
    // Waiting for money is not a failed attempt.
    if (error.kind === 'budget') await AiJob.updateOne(mine, { $set: { state: 'BUDGET_PAUSED', lastError: code, runAfter: new Date(Date.now() + BUDGET_CHECK) }, $inc: { attempts: -1 }, $unset: { leaseId: 1, leaseUntil: 1 } });
    else if ((known && error.kind !== 'retry') || job.attempts >= MAX_ATTEMPTS) await finish('FAILED', { lastError: code });
    else await finish('PENDING', { lastError: code, runAfter: new Date(Date.now() + backoff(job.attempts)) });
    // The code only: messages can contain user text.
    if (!known) console.error('AI job failed:', job.type, error.name);
  }
}

/** Runs what is due, one job after the other. */
export async function runDueAiJobs() {
  for (const [type, { feature, collect }] of handlers) {
    if (!collect || !aiFeatureEnabled(feature)) continue;
    // One feature that cannot queue its work must not stop the others.
    try { await collect(); } catch (error) { console.error('AI jobs could not be queued:', type, error.name); }
  }
  let done = 0;
  while (done < JOBS_PER_TICK) {
    const job = await claim(new Date());
    if (!job) break;
    await runJob(job);
    done++;
  }
  return done;
}

export function startAiWorker() {
  let running = false;
  const tick = async () => {
    if (running || mongoose.connection.readyState !== 1) return;
    running = true;
    try { await runDueAiJobs(); }
    catch { console.error('AI job queue unavailable.'); }
    finally { running = false; }
  };
  const timer = setInterval(tick, 15000); timer.unref(); return () => clearInterval(timer);
}
