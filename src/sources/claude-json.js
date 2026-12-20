import fs from 'node:fs';

/**
 * Read the stats fields from ~/.claude.json.
 *
 * This file also holds account details and other settings. Only the fields
 * listed here are copied out; nothing else is returned, printed or saved.
 *
 * @param {string[]} candidates  paths to try, first readable one wins
 * @returns {ClaudeJson|null}
 *
 * @typedef {object} ClaudeJson
 * @property {string} file                 which file was read
 * @property {string|null} firstStartTime  ISO time Claude Code first ran
 * @property {number} numStartups
 * @property {Record<string, ProjectLast>} projects  every folder Claude Code was used in
 *
 * @typedef {object} ProjectLast  stats for the *last* session in that folder only
 * @property {string|null} lastSessionId
 * @property {number} lastDurationMs
 * @property {number} lastLinesAdded
 * @property {number} lastLinesRemoved
 * @property {{ input: number, output: number, cacheRead: number, cacheWrite: number }} lastTokens
 */
export function readClaudeJson(candidates) {
  for (const file of candidates) {
    let raw;
    try {
      raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      continue;
    }
    if (!raw || typeof raw !== 'object') continue;

    const projects = {};
    if (raw.projects && typeof raw.projects === 'object') {
      for (const [folder, p] of Object.entries(raw.projects)) {
        const v = p && typeof p === 'object' ? p : {};
        projects[folder] = {
          lastSessionId: typeof v.lastSessionId === 'string' ? v.lastSessionId : null,
          lastDurationMs: num(v.lastDuration),
          lastLinesAdded: num(v.lastLinesAdded),
          lastLinesRemoved: num(v.lastLinesRemoved),
          lastTokens: {
            input: num(v.lastTotalInputTokens),
            output: num(v.lastTotalOutputTokens),
            cacheRead: num(v.lastTotalCacheReadInputTokens),
            cacheWrite: num(v.lastTotalCacheCreationInputTokens),
          },
        };
      }
    }

    return {
      file,
      firstStartTime: typeof raw.firstStartTime === 'string' ? raw.firstStartTime : null,
      numStartups: num(raw.numStartups),
      projects,
    };
  }
  return null;
}

const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
