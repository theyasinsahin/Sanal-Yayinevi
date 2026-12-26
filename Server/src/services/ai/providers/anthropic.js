import Anthropic, { APIConnectionError, APIError, CredentialsError } from '@anthropic-ai/sdk';
import { AiError } from '../errors.js';

let client;
// The queue decides about retries, so that every request is counted in the budget.
const getClient = () => (client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 0, timeout: 120000 }));
const NOT_SENT = new Set(['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'EHOSTUNREACH', 'ENETUNREACH', 'UND_ERR_CONNECT_TIMEOUT']);

/** Provider errors as our own codes; their messages can quote the request, so they are dropped here. */
export function translateError(error) {
  if (error instanceof CredentialsError) return new AiError('PROVIDER_SETTINGS', 'retry');
  if (error instanceof APIConnectionError) {
    for (let cause = error; cause; cause = cause.cause) if (NOT_SENT.has(cause.code)) return new AiError('UNREACHABLE', 'retry');
    return new AiError('ANSWER_LOST', 'lost');
  }
  if (error instanceof APIError && error.status) {
    if (error.status === 429) return new AiError('RATE_LIMITED', 'retry');
    if (error.status >= 500 || error.status === 408 || error.status === 409) return new AiError('PROVIDER_DOWN', 'retry');
    // Key, balance or model name: the work itself is fine and waits until the setting is corrected.
    if ([401, 402, 403, 404].includes(error.status)) return new AiError('PROVIDER_SETTINGS', 'retry');
    return new AiError('REQUEST_REJECTED');
  }
  return new AiError('ANSWER_LOST', 'lost');
}

export async function generate({ model, system, content, schema, maxTokens, effort }) {
  let message;
  try {
    message = await getClient().messages.create({
      model, max_tokens: maxTokens, system,
      messages: [{ role: 'user', content: [{ type: 'text', text: content }] }],
      output_config: { effort, format: { type: 'json_schema', schema } },
    });
  } catch (error) { throw translateError(error); }
  const { usage } = message;
  return {
    // Thinking blocks can come first; the answer is the last text.
    text: message.content.findLast(block => block.type === 'text')?.text ?? '',
    finished: message.stop_reason === 'end_turn', refused: message.stop_reason === 'refusal',
    inputTokens: usage.input_tokens + (usage.cache_creation_input_tokens || 0) + (usage.cache_read_input_tokens || 0), outputTokens: usage.output_tokens,
  };
}
