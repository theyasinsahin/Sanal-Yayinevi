// Compares the scores of the pre-assessment with those editors gave: Spearman rank correlation (does it order the
// manuscripts the same way?) and mean absolute difference in points (how far off is it?). Read-only.
//
//   MANUSCRIPT_EVAL_MONGO_URI=... npm run manuscripts:evaluate -- --database betik [--output report.json]
//
// A remote database also needs --allow-remote. The URI is never read from .env by this CLI.
import { writeFile } from 'node:fs/promises';
import mongoose from 'mongoose';
import { pathToFileURL } from 'node:url';
import ManuscriptEditorScore from '../models/manuscriptEditorScore.js';
import ManuscriptReview, { RUBRIC } from '../models/manuscriptReview.js';

const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
/** Ranks from 1; equal values share the middle of their places. */
export function ranks(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return values.map(value => (sorted.indexOf(value) + sorted.lastIndexOf(value)) / 2 + 1);
}
/** Null when it is undefined: fewer than three pairs, or one side always gave the same score. */
export function spearman(left, right) {
  if (left.length < 3) return null;
  const a = ranks(left), b = ranks(right), middleA = mean(a), middleB = mean(b);
  const spread = (list, middle) => Math.sqrt(list.reduce((sum, value) => sum + (value - middle) ** 2, 0));
  const size = spread(a, middleA) * spread(b, middleB);
  return size ? Number((a.reduce((sum, value, index) => sum + (value - middleA) * (b[index] - middleB), 0) / size).toFixed(3)) : null;
}

export async function evaluateManuscriptReviews() {
  const scores = await ManuscriptEditorScore.find().lean();
  const reviews = new Map((await ManuscriptReview.find({ _id: { $in: scores.map(score => score.reviewId) }, report: { $exists: true } }).select('report.rubric promptVersion').lean()).map(review => [String(review._id), review]));
  const byReview = new Map();
  for (const score of scores) if (reviews.has(String(score.reviewId))) byReview.set(String(score.reviewId), [...(byReview.get(String(score.reviewId)) || []), score.scores]);
  // Several editors of one manuscript count once, with their average.
  const compare = pairs => ({ spearman: spearman(pairs.map(pair => pair[0]), pairs.map(pair => pair[1])), meanAbsoluteDifference: pairs.length ? Number(mean(pairs.map(([model, editor]) => Math.abs(model - editor))).toFixed(3)) : null });
  const pairsOf = key => [...byReview].map(([id, editors]) => [reviews.get(id).report.rubric.find(item => item.key === key).score, mean(editors.map(item => item[key]))]);
  const perKey = RUBRIC.map(pairsOf);
  return {
    generatedAt: new Date().toISOString(), manuscripts: byReview.size, editorScores: [...byReview.values()].flat().length, promptVersions: [...new Set([...byReview.keys()].map(id => reviews.get(id).promptVersion))],
    rubric: Object.fromEntries(RUBRIC.map((key, index) => [key, compare(perKey[index])])),
    average: compare([...byReview].map((_, index) => [mean(perKey.map(pairs => pairs[index][0])), mean(perKey.map(pairs => pairs[index][1]))])),
  };
}

function parseArgs(args) {
  const values = new Map(), switches = new Set();
  for (let i = 0; i < args.length; i++) {
    if (['--database', '--output'].includes(args[i]) && args[i + 1] && !args[i + 1].startsWith('--')) values.set(args[i], args[++i]);
    else if (args[i] === '--allow-remote') switches.add(args[i]);
    else throw new Error(`Geçersiz seçenek: ${args[i]}`);
  }
  return { values, switches };
}

async function run() {
  const { values, switches } = parseArgs(process.argv.slice(2));
  const uri = process.env.MANUSCRIPT_EVAL_MONGO_URI, database = values.get('--database');
  if (!uri || !/^[\w-]+$/u.test(database || '')) throw new Error('Açık MANUSCRIPT_EVAL_MONGO_URI ve --database gerekli.');
  const authority = uri.match(/^mongodb(?:\+srv)?:\/\/([^/?]+)/u)?.[1]?.split('@').at(-1);
  if (!authority) throw new Error('Geçersiz MongoDB bağlantısı.');
  const local = authority.split(',').every(host => /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/iu.test(host));
  if (!local && !switches.has('--allow-remote')) throw new Error('Uzak bağlantı için --allow-remote gerekli.');
  await mongoose.connect(uri, { dbName: database, autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 10000 });
  try {
    const result = await evaluateManuscriptReviews();
    console.log(`Karşılaştırılan dosya: ${result.manuscripts}, editör puanı: ${result.editorScores}`);
    console.table({ ...result.rubric, ORTALAMA: result.average });
    if (values.has('--output')) await writeFile(values.get('--output'), `${JSON.stringify(result, null, 2)}\n`);
    else console.log(JSON.stringify(result, null, 2));
  } finally { await mongoose.disconnect(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch(error => { console.error(error.message); process.exit(1); });
}
