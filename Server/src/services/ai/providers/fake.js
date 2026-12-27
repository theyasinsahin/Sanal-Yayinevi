// Stands in for the real provider in tests and local development. Sends nothing anywhere.
const sample = schema => {
  if (schema.enum) return schema.enum[0];
  const type = [schema.type].flat()[0];
  if (type === 'object') return Object.fromEntries(Object.entries(schema.properties || {}).map(([key, value]) => [key, sample(value)]));
  return { array: [], string: 'Örnek metin', integer: 1, number: 1, boolean: false, null: null }[type];
};

export const fakeCalls = [];
let respond;
/** `handler(request)` returns the answer as an object, a raw `{ text, finished, refused }`, or throws. */
export function setFakeResponse(handler) { respond = handler; fakeCalls.length = 0; }

export async function generate(request) {
  fakeCalls.push(request);
  const answer = respond ? await respond(request, fakeCalls.length) : sample(request.schema);
  const raw = typeof answer?.text === 'string' && 'finished' in answer ? answer : { text: JSON.stringify(answer), finished: true };
  return { refused: false, inputTokens: Math.ceil((request.system.length + request.content.length) / 4), outputTokens: Math.ceil(raw.text.length / 4), ...raw };
}
