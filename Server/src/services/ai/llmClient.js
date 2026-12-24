import { createHash } from 'node:crypto';
import AiCall from '../../models/aiCall.js';
import AiUsage from '../../models/aiUsage.js';
import { aiFeatureEnabled, aiModels, aiProviderName, settings } from '../../config/aiAndModeration.js';
import { costUsd } from '../../config/aiPricing.js';
import { requireBudget } from './budget.js';
import { AiError } from './errors.js';
import { maskData } from './privacy.js';
import { matchesSchema } from './schema.js';

const DAY = 24 * 60 * 60 * 1000;
// Longer prompts cost five times as much on the default model.
export const MAX_PROMPT_TOKENS = 100000;
// Turkish text has more than two characters per token; counting two keeps every estimate on the safe side.
export const estimateTokens = text => Math.ceil(text.length / 2);
export const hashInput = value => createHash('sha256').update(typeof value === 'string' ? value : JSON.stringify(value)).digest('hex');

async function provider() {
  // The real one is loaded only when it is needed, and never in tests.
  return aiProviderName() === 'fake' ? import('./providers/fake.js') : import('./providers/anthropic.js');
}
// "<" is written as an escape, so no text inside the data can close the block.
export const dataBlock = data => `<veri>\n${JSON.stringify(data).replaceAll('<', '\\u003c')}\n</veri>`;

function readAnswer(answer, schema) {
  if (answer.refused) throw new AiError('REFUSED');
  if (!answer.finished) return undefined;
  let value;
  try { value = JSON.parse(answer.text); } catch { return undefined; }
  return matchesSchema(schema, value) ? value : undefined;
}

/** Claims the request, or returns the answer that was already paid for. */
async function claimCall(callId) {
  await AiCall.init();
  try {
    await AiCall.create({ _id: callId, expiresAt: new Date(Date.now() + settings.aiCallDays * DAY) });
    return null;
  } catch (error) { if (error.code !== 11000) throw error; }
  const earlier = await AiCall.findById(callId).lean();
  if (earlier?.state === 'DONE') return earlier;
  return { interrupted: true, counted: earlier?.state === 'LOST' };
}

/**
 * Sends one structured request and returns the validated answer. `data` is plain data taken from user content; it is
 * masked here and travels apart from the instructions. Only the job queue calls this, never a request handler.
 */
export async function askModel({ feature, prompt, data, jobId }) {
  if (!aiFeatureEnabled(feature)) throw new AiError('FEATURE_OFF', 'retry');
  const model = aiModels()[prompt.model], content = dataBlock(maskData(data));
  const promptTokens = estimateTokens(prompt.system + JSON.stringify(prompt.sentSchema) + content);
  if (promptTokens > MAX_PROMPT_TOKENS) throw new AiError('PROMPT_TOO_LONG');
  const worstCase = costUsd(model, promptTokens, prompt.maxTokens);
  const record = values => AiUsage.create({ feature, model, promptVersion: prompt.version, jobId, ...values });
  const recordLost = () => record({ inputTokens: promptTokens, outputTokens: prompt.maxTokens, costUsd: worstCase, estimated: true });

  const callId = hashInput([feature, model, prompt.version, String(jobId || ''), content]);
  const earlier = await claimCall(callId);
  if (earlier?.state === 'DONE') return earlier.output;
  if (earlier) {
    // The server stopped while the provider was answering. The request may be on the bill, so it is not repeated.
    const first = !earlier.counted && await AiCall.findOneAndUpdate({ _id: callId, state: 'STARTED' }, { $set: { state: 'LOST' } });
    if (first) await recordLost();
    throw new AiError('ANSWER_LOST');
  }

  try {
    const { generate } = await provider();
    // One second try for an answer that does not fit the schema.
    for (let attempt = 1; attempt <= 2; attempt++) {
      await requireBudget(worstCase);
      const answer = await generate({ model, system: prompt.system, content, schema: prompt.sentSchema, maxTokens: prompt.maxTokens, effort: prompt.effort });
      await record({ inputTokens: answer.inputTokens, outputTokens: answer.outputTokens, costUsd: costUsd(model, answer.inputTokens, answer.outputTokens) });
      const output = readAnswer(answer, prompt.schema);
      if (output !== undefined) {
        await AiCall.updateOne({ _id: callId }, { $set: { state: 'DONE', output } });
        return output;
      }
    }
    throw new AiError('INVALID_ANSWER');
  } catch (error) {
    if (error instanceof AiError && error.kind === 'lost') {
      await AiCall.updateOne({ _id: callId }, { $set: { state: 'LOST' } });
      await recordLost();
      throw new AiError(error.code);
    }
    // Nothing is outstanding: the same request may be sent again when its job runs again.
    if (error instanceof AiError) await AiCall.deleteOne({ _id: callId });
    throw error;
  }
}
