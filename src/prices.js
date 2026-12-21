/**
 * What Claude Code use would have cost at Claude API list prices.
 *
 * Most people use a subscription, so this is a "what if" number, not a bill.
 * Prices are USD per million tokens from Anthropic's pricing page, checked
 * on the date below. Cache writes use the 5-minute rate, so the estimate
 * leans low when Claude Code used the 1-hour cache.
 */

export const PRICES_CHECKED = '2026-12-21';
export const PRICES_URL = 'https://platform.claude.com/docs/en/about-claude/pricing';

// [input, 5-minute cache write, cache read, output] per million tokens,
// keyed by the display name from stats.displayModelName().
const PRICES = {
  'Fable 5.2': [8, 10, 0.2, 40],
  'Mythos 5.2': [8, 10, 0.2, 40],
  'Fable 5.1': [10, 12.5, 0.25, 50],
  'Mythos 5.1': [10, 12.5, 0.25, 50],
  'Fable 5': [10, 12.5, 1, 50],
  'Mythos 5': [10, 12.5, 1, 50],
  'Opus 5.5': [4, 5, 0.2, 20],
  'Opus 5': [5, 6.25, 0.5, 25],
  'Opus 4.8': [5, 6.25, 0.5, 25],
  'Opus 4.7': [5, 6.25, 0.5, 25],
  'Opus 4.6': [5, 6.25, 0.5, 25],
  'Opus 4.5': [5, 6.25, 0.5, 25],
  'Opus 4.1': [15, 18.75, 1.5, 75],
  'Opus 4': [15, 18.75, 1.5, 75],
  'Sonnet 5.5': [2, 2.5, 0.1, 10],
  'Sonnet 5': [2, 2.5, 0.2, 10],
  'Sonnet 4.6': [3, 3.75, 0.3, 15],
  'Sonnet 4.5': [3, 3.75, 0.3, 15],
  'Sonnet 4': [3, 3.75, 0.3, 15],
  'Haiku 4.5': [1, 1.25, 0.1, 5],
};
// Haiku 5.5 is priced by prompt length.
const HAIKU_55 = { small: [0.1, 0.125, 0.01, 0.5], large: [0.5, 0.625, 0.05, 2.5], limit: 100_000 };

/**
 * Price of one reply in USD, or null when the model has no known price.
 * @param {string|null} model  display name, e.g. "Opus 5.5"
 * @param {{ input: number, output: number, cacheRead: number, cacheWrite: number }} u
 */
export function replyCost(model, u) {
  let p = model ? PRICES[model] : null;
  if (model === 'Haiku 5.5') p = u.input + u.cacheRead + u.cacheWrite > HAIKU_55.limit ? HAIKU_55.large : HAIKU_55.small;
  if (!p) return null;
  return (u.input * p[0] + u.cacheWrite * p[1] + u.cacheRead * p[2] + u.output * p[3]) / 1_000_000;
}
