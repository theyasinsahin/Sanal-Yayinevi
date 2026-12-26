import mongoose from 'mongoose';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as db from './db.js';
import { archivePrintFundingData, archivedCollections, isLocalDatabase, parseArguments } from '../src/scripts/archivePrintFundingData.js';

const raw = name => mongoose.connection.db.collection(name);
let directory;

beforeAll(async () => await db.connect());
afterAll(async () => await db.closeDatabase());
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'betik-archive-'));
  await raw('fundingcampaigns').insertMany([{ state: 'SUCCEEDED', targetMinor: 1000 }, { state: 'FAILED', targetMinor: 2000 }]);
  await raw('printpreorders').insertOne({ shippingAddress: { iv: 'aa', data: 'şifreli' } });
  await raw('printinterests').insertOne({ bookId: new mongoose.Types.ObjectId(), userId: new mongoose.Types.ObjectId() });
});
afterEach(async () => {
  await rm(directory, { recursive: true, force: true });
  for (const { name } of await mongoose.connection.db.listCollections().toArray()) await raw(name).drop();
});

const run = (options, env = { NODE_ENV: 'development' }) => archivePrintFundingData(mongoose.connection.db, options, env);
const files = () => readdir(directory);

describe('archived print funding data', () => {
  it('only counts records by default', async () => {
    const report = await run({});
    expect(report).toMatchObject({ mode: 'dry-run', exported: false, dropped: [] });
    expect(report.counts).toMatchObject({ fundingcampaigns: 2, printpreorders: 1, transactions: 0 });
    expect(await raw('fundingcampaigns').countDocuments()).toBe(2);
    expect(await files()).toEqual([]);
  });

  it('never touches print interest, which readers keep', async () => {
    expect(archivedCollections).not.toContain('printinterests');
    await run({ exportDirectory: directory, drop: true });
    expect(await raw('printinterests').countDocuments()).toBe(1);
  });

  it('exports every non-empty collection without deleting it', async () => {
    const report = await run({ exportDirectory: directory });
    expect(report).toMatchObject({ mode: 'export', exported: true, dropped: [] });
    expect((await files()).sort()).toEqual(['fundingcampaigns.json', 'manifest.json', 'printpreorders.json']);
    const campaigns = JSON.parse(await readFile(join(directory, 'fundingcampaigns.json'), 'utf8'));
    expect(campaigns.map(item => item.state).sort()).toEqual(['FAILED', 'SUCCEEDED']);
    expect(campaigns[0]._id.$oid).toMatch(/^[a-f0-9]{24}$/);
    expect(await raw('fundingcampaigns').countDocuments()).toBe(2);
  });

  it('keeps encrypted addresses encrypted in the export', async () => {
    await run({ exportDirectory: directory });
    const [order] = JSON.parse(await readFile(join(directory, 'printpreorders.json'), 'utf8'));
    expect(order.shippingAddress).toEqual({ iv: 'aa', data: 'şifreli' });
  });

  it('refuses to delete without an export in the same run', async () => {
    await expect(run({ drop: true })).rejects.toThrow('--export');
    expect(await raw('fundingcampaigns').countDocuments()).toBe(2);
  });

  it('does not overwrite an earlier export, and then deletes nothing', async () => {
    await run({ exportDirectory: directory });
    await expect(run({ exportDirectory: directory, drop: true })).rejects.toThrow();
    expect(await raw('fundingcampaigns').countDocuments()).toBe(2);
  });

  it('deletes only the archived collections after a complete export', async () => {
    await raw('books').insertOne({ title: 'Kalan kitap' });
    const report = await run({ exportDirectory: directory, drop: true });
    expect(report.dropped.sort()).toEqual(['fundingcampaigns', 'printpreorders']);
    const names = (await mongoose.connection.db.listCollections().toArray()).map(item => item.name);
    expect(names).not.toContain('fundingcampaigns');
    expect(names).toEqual(expect.arrayContaining(['books', 'printinterests']));
  });

  it.each([[{}], [{ exportDirectory: '/tmp/x' }], [{ exportDirectory: '/tmp/x', drop: true }]])('always stops in production: %j', async options => {
    await expect(run(options, { NODE_ENV: 'production' })).rejects.toThrow('üretim');
    expect(await raw('fundingcampaigns').countDocuments()).toBe(2);
  });

  it('recognizes only this computer as a local database', () => {
    expect(isLocalDatabase('mongodb://localhost:27017/betik_dev')).toBe(true);
    expect(isLocalDatabase('mongodb://user:pass@127.0.0.1/x')).toBe(true);
    expect(isLocalDatabase('mongodb+srv://user:pass@cluster.mongodb.net/x')).toBe(false);
    expect(isLocalDatabase('mongodb://localhost,example.com/x')).toBe(false);
  });

  it('parses the command line strictly', () => {
    expect(parseArguments([])).toEqual({ exportDirectory: null, drop: false, allowRemote: false });
    expect(parseArguments(['--dry-run'])).toEqual({ exportDirectory: null, drop: false, allowRemote: false });
    expect(parseArguments(['--export', 'dizin', '--drop'])).toEqual({ exportDirectory: 'dizin', drop: true, allowRemote: false });
    expect(() => parseArguments(['--export'])).toThrow();
    expect(() => parseArguments(['--dorp'])).toThrow('Bilinmeyen');
    expect(() => parseArguments(['--dry-run', '--drop'])).toThrow();
  });
});
