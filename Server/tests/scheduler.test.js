import { jest } from '@jest/globals';
import { connect, clearDatabase, closeDatabase } from './db.js';
import JobRun from '../src/models/jobRun.js';
import { defineScheduledJob, hourly, runDueJobs } from '../src/services/scheduler.js';

const now = new Date('2027-01-04T06:30:00Z'), later = minutes => new Date(now.getTime() + minutes * 60000);
beforeAll(connect);
afterAll(closeDatabase);
beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => {}));
afterEach(async () => { jest.restoreAllMocks(); await clearDatabase(); });

test('a slot runs once, also when several servers ask at the same moment', async () => {
  const run = jest.fn(async () => {});
  defineScheduledJob('once', { key: hourly, run });
  await Promise.all([1, 2, 3].map(() => runDueJobs({ now, only: ['once'] })));
  await runDueJobs({ now: later(20), only: ['once'] });
  expect(run).toHaveBeenCalledTimes(1);
  await runDueJobs({ now: later(60), only: ['once'] });
  expect(run).toHaveBeenCalledTimes(2);
});

test('a job without a due slot does nothing', async () => {
  const run = jest.fn();
  defineScheduledJob('idle', { key: () => null, run });
  expect(await runDueJobs({ now, only: ['idle'] })).toEqual([]);
  expect(await JobRun.countDocuments()).toBe(0);
});

test('a failed run is tried three times for its slot and does not stop the others', async () => {
  const broken = jest.fn(async () => { throw new Error('gizli ayrıntı'); }), healthy = jest.fn(async () => {});
  defineScheduledJob('broken', { key: () => 'slot', run: broken });
  defineScheduledJob('healthy', { key: () => 'slot', run: healthy });
  for (let round = 0; round < 5; round++) await runDueJobs({ now, only: ['broken', 'healthy'] });
  expect(broken).toHaveBeenCalledTimes(3);
  expect(healthy).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(console.error.mock.calls)).not.toContain('gizli');
});

test('a run cut off by a restart is taken over after its lease', async () => {
  const run = jest.fn(async () => {});
  defineScheduledJob('cut', { key: () => 'slot', run });
  await JobRun.create({ name: 'cut', key: 'slot', state: 'RUNNING', leaseId: 'dead', leaseUntil: later(10), attempts: 1 });
  await runDueJobs({ now, only: ['cut'] });
  expect(run).not.toHaveBeenCalled();
  expect(await runDueJobs({ now: later(11), only: ['cut'] })).toEqual(['cut']);
});
