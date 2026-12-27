// Small scheduler for jobs that belong to a time slot. Each slot runs once across all servers; a run cut off by a
// restart is taken over when its lease passes. Work must be safe to repeat and must look at stored dates, so that a
// server that slept through some slots catches up at its next one.
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import JobRun from '../models/jobRun.js';

const LEASE_MS = 10 * 60000;
const MAX_ATTEMPTS = 3;
const TICK_MS = 60000;
const jobs = new Map();

export const hourly = now => now.toISOString().slice(0, 13);
/**
 * `key(now)` names the slot, or returns null when nothing is due. A job without `key` runs on every tick of every server
 * and leaves no record; it must claim each piece of its work itself.
 */
export function defineScheduledJob(name, { key, run }) { jobs.set(name, { key, run }); }

async function claim(name, key, now) {
  const run = { $set: { state: 'RUNNING', leaseId: randomUUID(), leaseUntil: new Date(now.getTime() + LEASE_MS) }, $inc: { attempts: 1 } };
  const retry = { name, key, attempts: { $lt: MAX_ATTEMPTS }, $or: [{ state: 'FAILED' }, { state: 'RUNNING', leaseUntil: { $lte: now } }] };
  const taken = await JobRun.findOneAndUpdate(retry, run, { returnDocument: 'after' });
  if (taken) return taken;
  try { return await JobRun.create({ name, key, ...run.$set, attempts: 1 }); }
  catch (error) { if (error.code === 11000) return null; throw error; }
}

/** Runs every job that is due and has not run for its slot. Returns the names that ran. */
export async function runDueJobs({ now = new Date(), only = [...jobs.keys()] } = {}) {
  await JobRun.init();
  const finished = [];
  for (const name of only) {
    const job = jobs.get(name), key = job.key?.(now);
    if (job.key && !key) continue;
    // One broken job must not stop the others.
    try {
      if (!job.key) { await job.run(now); finished.push(name); continue; }
      const run = await claim(name, key, now);
      if (!run) continue;
      const finish = state => JobRun.updateOne({ _id: run._id, leaseId: run.leaseId }, { $set: { state, finishedAt: new Date() } });
      try { await job.run(now); await finish('DONE'); finished.push(name); }
      catch (error) { console.error('Scheduled job failed:', name, error.name); await finish('FAILED'); }
    } catch (error) { console.error('Scheduled job could not run:', name, error.name); }
  }
  return finished;
}

export function startScheduler() {
  let running = false;
  const tick = async () => {
    if (running || mongoose.connection.readyState !== 1) return;
    running = true;
    try { await runDueJobs(); } catch { console.error('Scheduler unavailable.'); } finally { running = false; }
  };
  const timer = setInterval(tick, TICK_MS); timer.unref(); return () => clearInterval(timer);
}
