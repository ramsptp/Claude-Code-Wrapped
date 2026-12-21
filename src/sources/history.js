import fs from 'node:fs';
import path from 'node:path';
import { countWords } from '../words.js';

/**
 * Read <dataDir>/history.jsonl: prompts typed in the terminal CLI.
 * Only the time, project and session are kept. The prompt text
 * ("display") and pasted content are dropped and never stored. With
 * { words: true }, polite-word counts (numbers only) are kept for each prompt.
 *
 * @param {string} dataDir
 * @param {{ words?: boolean }} [opts]
 * @returns {{ ts: number, project: string|null, sessionId: string|null, words?: import('../words.js').WordCounts }[]}
 */
export function readHistory(dataDir, { words = false } = {}) {
  let text;
  try {
    text = fs.readFileSync(path.join(dataDir, 'history.jsonl'), 'utf8');
  } catch {
    return [];
  }
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line) continue;
    let rec;
    try {
      rec = JSON.parse(line);
    } catch {
      continue;
    }
    if (!rec || typeof rec.timestamp !== 'number' || !Number.isFinite(rec.timestamp)) continue;
    const entry = {
      ts: rec.timestamp,
      project: typeof rec.project === 'string' ? rec.project : null,
      sessionId: typeof rec.sessionId === 'string' ? rec.sessionId : null,
    };
    if (words && typeof rec.display === 'string') entry.words = countWords(rec.display);
    out.push(entry);
  }
  return out;
}
