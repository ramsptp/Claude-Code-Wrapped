import os from 'node:os';
import { findDataDirs, listSessionFiles, claudeJsonCandidates } from '../find.js';
import { readSessionFile } from './sessions.js';
import { readStatsCache } from './stats-cache.js';
import { readHistory } from './history.js';
import { readClaudeJson } from './claude-json.js';

/**
 * Find every data folder and read all four sources from each.
 *
 * @param {object} [opts]  same as findDataDirs: { dir, env, home }, plus words: false to skip word counts
 * @returns {Promise<{ checked: string[], folders: FolderData[] }>}
 *
 * @typedef {object} FolderData
 * @property {string} dir
 * @property {import('./sessions.js').SessionData[]} sessions
 * @property {import('./stats-cache.js').StatsCache|null} statsCache
 * @property {ReturnType<typeof readHistory>} history
 * @property {import('./claude-json.js').ClaudeJson|null} claudeJson
 */
export async function loadAll(opts = {}) {
  const home = opts.home ?? os.homedir();
  const { dirs, checked } = findDataDirs({ ...opts, home });
  const words = opts.words !== false;
  const folders = [];
  for (const dir of dirs) {
    const sessions = [];
    for (const file of listSessionFiles(dir)) {
      try {
        sessions.push(await readSessionFile(file, { words }));
      } catch {
        // Unreadable file: skip it rather than fail the whole run.
      }
    }
    folders.push({
      dir,
      sessions,
      statsCache: readStatsCache(dir),
      history: readHistory(dir, { words }),
      claudeJson: readClaudeJson(claudeJsonCandidates(dir, home)),
    });
  }
  return { checked, folders };
}

export { readSessionFile, readStatsCache, readHistory, readClaudeJson };
