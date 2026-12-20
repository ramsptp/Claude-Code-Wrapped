import fs from 'node:fs';
import path from 'node:path';

/**
 * Read <dataDir>/stats-cache.json, the cache behind Claude Code's /stats.
 * It keeps daily totals even after old session files are deleted, but only
 * up to the last time /stats ran. Returns null if missing or unreadable.
 *
 * @param {string} dataDir
 * @returns {StatsCache|null}
 *
 * @typedef {object} StatsCache
 * @property {string|null} lastComputedDate        "YYYY-MM-DD"
 * @property {string|null} firstSessionDate        ISO time
 * @property {{ date: string, messages: number, sessions: number, toolCalls: number }[]} days
 * @property {{ date: string, tokensByModel: Record<string, number> }[]} dailyModelTokens
 * @property {Record<string, { input: number, output: number, cacheRead: number, cacheWrite: number }>} modelUsage
 * @property {Record<string, number>} hourCounts   hour "0"-"23" -> sessions started
 * @property {{ durationMs: number, messages: number, ts: string|null }|null} longestSession
 * @property {number} totalSessions
 * @property {number} totalMessages
 */
export function readStatsCache(dataDir) {
  const raw = readJson(path.join(dataDir, 'stats-cache.json'));
  if (!raw || typeof raw !== 'object') return null;

  const days = arr(raw.dailyActivity)
    .filter((d) => d && isDate(d.date))
    .map((d) => ({ date: d.date, messages: num(d.messageCount), sessions: num(d.sessionCount), toolCalls: num(d.toolCallCount) }));

  const dailyModelTokens = arr(raw.dailyModelTokens)
    .filter((d) => d && isDate(d.date) && d.tokensByModel && typeof d.tokensByModel === 'object')
    .map((d) => ({ date: d.date, tokensByModel: numMap(d.tokensByModel) }));

  const modelUsage = {};
  if (raw.modelUsage && typeof raw.modelUsage === 'object') {
    for (const [model, u] of Object.entries(raw.modelUsage)) {
      if (!u || typeof u !== 'object') continue;
      modelUsage[model] = {
        input: num(u.inputTokens),
        output: num(u.outputTokens),
        cacheRead: num(u.cacheReadInputTokens),
        cacheWrite: num(u.cacheCreationInputTokens),
      };
    }
  }

  const ls = raw.longestSession;
  return {
    lastComputedDate: isDate(raw.lastComputedDate) ? raw.lastComputedDate : null,
    firstSessionDate: typeof raw.firstSessionDate === 'string' ? raw.firstSessionDate : null,
    days,
    dailyModelTokens,
    modelUsage,
    hourCounts: raw.hourCounts && typeof raw.hourCounts === 'object' ? numMap(raw.hourCounts) : {},
    longestSession: ls && typeof ls === 'object'
      ? { durationMs: num(ls.duration), messages: num(ls.messageCount), ts: typeof ls.timestamp === 'string' ? ls.timestamp : null }
      : null,
    totalSessions: num(raw.totalSessions),
    totalMessages: num(raw.totalMessages),
  };
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

const arr = (v) => (Array.isArray(v) ? v : []);
const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
function numMap(o) {
  const out = {};
  for (const [k, v] of Object.entries(o)) out[k] = num(v);
  return out;
}
