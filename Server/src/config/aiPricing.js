// US dollars per million tokens, checked on 2026-12-24 at https://platform.claude.com/docs/en/about-claude/pricing
// A model can be used only when it is listed here: without its price the monthly budget could not be kept.
// `upTo` is the longest prompt, in tokens, that the rate covers; a longer prompt pays the next rate for all its tokens.
const PRICES = Object.freeze({
  'claude-haiku-5-5': [{ upTo: 100000, input: 0.10, output: 0.50 }, { upTo: Infinity, input: 0.50, output: 2.50 }],
  'claude-sonnet-5-6': [{ upTo: Infinity, input: 2, output: 10 }],
  'claude-opus-5-6': [{ upTo: Infinity, input: 4, output: 20 }],
});

export const isPricedModel = model => Object.hasOwn(PRICES, model);

export function costUsd(model, inputTokens, outputTokens) {
  if (!isPricedModel(model)) throw new Error(`No price for model ${model}`);
  const rate = PRICES[model].find(item => inputTokens <= item.upTo);
  return (inputTokens * rate.input + outputTokens * rate.output) / 1e6;
}
