import fs from 'node:fs';
import path from 'node:path';

/**
 * Read <dataDir>/history.jsonl: prompts typed in the terminal CLI.
 * Only the time, project and session are kept. The prompt text
 * ("display") and pasted content are dropped and never stored.
 *
 * @param {string} dataDir
 * @returns {{ ts: number, project: string|null, sessionId: string|null }[]}
 */
export function readHistory(dataDir) {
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
    out.push({
      ts: rec.timestamp,
      project: typeof rec.project === 'string' ? rec.project : null,
      sessionId: typeof rec.sessionId === 'string' ? rec.sessionId : null,
    });
  }
  return out;
}
