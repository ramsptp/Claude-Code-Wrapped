import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Our own archive at ~/.claude-code-wrapped/archive.json.
 *
 * Claude Code deletes session files after about 30 days. Every run saves the
 * detailed days and session summaries here, so they survive that cleanup.
 * It holds counts, times, model names and project folder paths only
 * (including word counts, program names like "git" and the API price estimate):
 * no prompt text, code or file contents.
 *
 * Claude Code's own files are never written to.
 */

export const ARCHIVE_VERSION = 1;

export function defaultArchivePath(home = os.homedir()) {
  return path.join(home, '.claude-code-wrapped', 'archive.json');
}

/**
 * @param {string} file
 * @returns {{ version: number, updatedAt: string|null, days: Record<string, import('./merge.js').Day>,
 *             sessions: Record<string, import('./merge.js').SessionSummary> }}
 */
export function readArchive(file) {
  const empty = { version: ARCHIVE_VERSION, updatedAt: null, days: {}, sessions: {} };
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return empty;
  }
  if (!raw || typeof raw !== 'object' || raw.version !== ARCHIVE_VERSION) return empty;
  const days = {};
  for (const [date, d] of Object.entries(raw.days ?? {})) {
    if (d && d.date === date && d.source === 'sessions' && Array.isArray(d.hours)) days[date] = d;
  }
  const sessions = {};
  for (const [id, s] of Object.entries(raw.sessions ?? {})) {
    if (s && s.id === id && typeof s.start === 'number') sessions[id] = s;
  }
  return { version: ARCHIVE_VERSION, updatedAt: raw.updatedAt ?? null, days, sessions };
}

/**
 * Save detailed days and sessions from a merge. Only "sessions" days are
 * archived: /stats cache and history days can always be read again.
 * Writes to a temp file first so a crash never leaves a half-written archive.
 *
 * @param {string} file
 * @param {import('./merge.js').Merged} merged
 * @returns {{ days: number, sessions: number }}
 */
export function writeArchive(file, merged, now = new Date()) {
  const days = {};
  for (const [date, d] of Object.entries(merged.days)) if (d.source === 'sessions') days[date] = d;
  const data = { version: ARCHIVE_VERSION, updatedAt: now.toISOString(), days, sessions: merged.sessions };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, file);
  return { days: Object.keys(days).length, sessions: Object.keys(merged.sessions).length };
}
