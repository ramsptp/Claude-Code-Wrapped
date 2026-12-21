/**
 * Polite-word counts for the "manners" slide.
 *
 * Runs on prompt text while it is being read and returns numbers only:
 * the text itself is never kept, stored or shown. Turn it off with --no-words.
 */

const PATTERNS = {
  please: /\b(?:please|pls|plz)\b/gi,
  thanks: /\b(?:thanks|thank|thx)\b/gi,
  sorry: /\b(?:sorry|apologies|apologise|apologize)\b/gi,
};

/** @typedef {{ please: number, thanks: number, sorry: number, total: number }} WordCounts */

/** @returns {WordCounts} */
export function emptyWords() {
  return { please: 0, thanks: 0, sorry: 0, total: 0 };
}

/**
 * Count polite words and all words in something the person typed.
 * Pasted code blocks and tool-inserted tags (<ide_selection>…</ide_selection>
 * and the like) are skipped, so only the person's own words count.
 * @param {string} text
 * @returns {WordCounts}
 */
export function countWords(text) {
  const own = String(text)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/<([a-zA-Z][\w-]*)\b[^>]*>[\s\S]*?<\/\1>/g, ' ');
  const out = emptyWords();
  for (const [key, re] of Object.entries(PATTERNS)) out[key] = (own.match(re) ?? []).length;
  out.total = (own.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;
  return out;
}

/** Add b into a (missing fields count as 0). */
export function addWords(a, b) {
  if (!b) return a;
  for (const k of ['please', 'thanks', 'sorry', 'total']) a[k] = (a[k] ?? 0) + (b[k] ?? 0);
  return a;
}
