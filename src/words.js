/**
 * Word counts for the "manners" and "habits" slides.
 *
 * Runs on text while it is being read and returns numbers only: the text
 * itself is never kept, stored or shown. Turn it off with --no-words.
 */

const PATTERNS = {
  please: /\b(?:please|pls|plz)\b/gi,
  thanks: /\b(?:thanks|thank|thx)\b/gi,
  sorry: /\b(?:sorry|apologies|apologise|apologize)\b/gi,
  swears: /\b(?:fuck\w*|f+ck\w*|shit\w*|bullshit|damn\w*|goddamn\w*|crap\w*|wtf|ffs|omfg|bloody|bastard\w*|hell)\b/gi,
  stillBroken: /\b(?:still (?:not|doesn['’]?t|does not|isn['’]?t|is not|broken|failing|fails|wrong|the same|happening|there)|(?:doesn['’]?t|does not|didn['’]?t|did not|isn['’]?t|is not) work(?:ing)?|not working|broken again|same (?:error|issue|problem))\b/gi,
};

// Whole prompts that just wave Claude on.
const GO_ON = new Set([
  'continue', 'go on', 'go ahead', 'keep going', 'carry on', 'proceed', 'go', 'next', 'resume',
  'yes', 'y', 'yep', 'yup', 'yeah', 'ya', 'ok', 'okay', 'k', 'kk', 'sure', 'do it', 'yes do it', 'ok do it',
  'yes please', 'ok go on', 'ok go', 'ok continue', 'yes continue', 'sounds good', 'lgtm', 'go for it', 'ship it',
]);

/**
 * @typedef {object} WordCounts
 * @property {number} please
 * @property {number} thanks
 * @property {number} sorry
 * @property {number} total          words typed
 * @property {number} [swears]
 * @property {number} [stillBroken]  "still not working", "doesn't work", …
 * @property {number} [goOn]         prompts that were just "continue", "yes", "go on", …
 * @property {number} [yells]        prompts typed mostly in CAPITALS
 * @property {number} [claudeWords]  words Claude wrote back
 * @property {number} [absolutelyRight] Claude replies with "You're absolutely right"
 */

const KEYS = ['please', 'thanks', 'sorry', 'total', 'swears', 'stillBroken', 'goOn', 'yells', 'claudeWords', 'absolutelyRight'];

/** @returns {WordCounts} */
export function emptyWords() {
  return Object.fromEntries(KEYS.map((k) => [k, 0]));
}

/**
 * Count words in something the person typed.
 * Pasted code blocks and tool-inserted tags (<ide_selection>…</ide_selection>
 * and the like) are skipped, so only the person's own words count.
 * @param {string} text
 * @returns {WordCounts}
 */
export function countWords(text) {
  const own = ownWords(text);
  const out = emptyWords();
  for (const [key, re] of Object.entries(PATTERNS)) out[key] = (own.match(re) ?? []).length;
  out.total = countAll(own);
  const bare = own.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (GO_ON.has(bare)) out.goOn = 1;
  const letters = own.match(/\p{L}/gu) ?? [];
  const upper = own.match(/\p{Lu}/gu) ?? [];
  if (letters.length >= 8 && upper.length / letters.length >= 0.7) out.yells = 1;
  return out;
}

/**
 * Count what Claude wrote in one text block of a reply: all words, and
 * whether it said "You're absolutely right". Numbers only.
 * @param {string} text
 */
export function countClaude(text) {
  const own = ownWords(text);
  return {
    claudeWords: countAll(own),
    absolutelyRight: /\byou(?:['’]re| are) absolutely right\b/i.test(own) ? 1 : 0,
  };
}

/** Add b into a (missing fields count as 0). */
export function addWords(a, b) {
  if (!b) return a;
  for (const k of KEYS) if (b[k] || a[k] == null) a[k] = (a[k] ?? 0) + (b[k] ?? 0);
  return a;
}

function ownWords(text) {
  return String(text)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/<([a-zA-Z][\w-]*)\b[^>]*>[\s\S]*?<\/\1>/g, ' ');
}

function countAll(s) {
  return (s.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;
}
