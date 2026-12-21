/**
 * Combine every source into one day-by-day picture.
 *
 * Each calendar day (local time) comes from the best source that has it:
 *   1. session files or the archive (full detail: tools, tokens, hours, projects)
 *   2. the /stats cache (daily totals only)
 *   3. prompt history (prompt times and projects only)
 * A day is never counted from two sources.
 *
 * "tokens" always means input + output tokens, which is what the /stats
 * cache stores, so old and new days are comparable. Cache tokens are kept
 * separately for detailed days.
 */

import { emptyWords, addWords } from './words.js';
import { displayModelName } from './stats.js';
import { replyCost } from './prices.js';

/** @typedef {'sessions'|'stats-cache'|'history'} DaySource */

/**
 * @typedef {object} Day
 * @property {string} date          YYYY-MM-DD, local time
 * @property {DaySource} source
 * @property {number} prompts       prompts the person typed (0 when unknown)
 * @property {number} messages      prompts + Claude replies (or /stats message count)
 * @property {number} sessions
 * @property {number} toolCalls
 * @property {number} tokens        input + output
 * @property {number} cacheRead
 * @property {number} cacheWrite
 * @property {Record<string, number>} tokensByModel
 * @property {Record<string, number>} tools
 * @property {number[]} hours       24 prompt counts by local hour
 * @property {Record<string, number>} projects  folder path -> messages
 * @property {number} linesAdded
 * @property {number} linesRemoved
 * @property {number} activeMs      time spent that day (breaks over 30 min left out); 0 for /stats cache days
 * @property {number} interruptions times the person stopped Claude mid-reply
 * @property {number} [limitHits]   times a usage limit was hit (older archives lack it)
 * @property {number} [limitHitsHour]   of those, the 5-hour limit
 * @property {number} [limitHitsWeekly] of those, a weekly limit
 * @property {import('./words.js').WordCounts} words  word counts (never the text)
 * @property {Record<string, number>} programs  well-known programs Claude ran with Bash ("git status")
 * @property {number} apiCost       USD at Claude API list prices (replies with a known price)
 */

/**
 * @typedef {object} SessionSummary
 * @property {string} id
 * @property {string|null} project
 * @property {number} start   ms
 * @property {number} end     ms
 * @property {number} activeMs time spent, ignoring breaks longer than 30 minutes
 * @property {number} prompts
 * @property {number} messages
 */

/**
 * @typedef {object} Merged
 * @property {Record<string, Day>} days
 * @property {Record<string, SessionSummary>} sessions  detailed sessions only
 * @property {{ firstStartTime: string|null, numStartups: number, projectsEver: string[],
 *              statsCacheLastComputed: string|null, statsCacheLongest: object|null }} meta
 */

/**
 * @param {import('./sources/index.js').FolderData[]} folders
 * @param {{ days?: Record<string, Day>, sessions?: Record<string, SessionSummary> }|null} [archive]
 * @returns {Merged}
 */
export function mergeSources(folders, archive = null) {
  const resolve = makeProjectResolver(folders);
  const fresh = buildDetailedDays(folders, resolve);

  // 1. Detailed days: fresh session data or archive, whichever saw more of that day.
  const days = {};
  for (const d of Object.values(archive?.days ?? {})) days[d.date] = d;
  for (const d of Object.values(fresh.days)) {
    const old = days[d.date];
    if (!old || d.messages >= old.messages) days[d.date] = d;
  }
  const sessions = { ...(archive?.sessions ?? {}) };
  for (const s of Object.values(fresh.sessions)) {
    const old = sessions[s.id];
    if (!old || s.messages >= old.messages) sessions[s.id] = s;
  }

  // 2. /stats cache fills days without detail.
  let statsCacheLastComputed = null;
  let statsCacheLongest = null;
  for (const f of folders) {
    const c = f.statsCache;
    if (!c) continue;
    if (!statsCacheLastComputed || (c.lastComputedDate && c.lastComputedDate > statsCacheLastComputed)) {
      statsCacheLastComputed = c.lastComputedDate;
    }
    if (c.longestSession && (!statsCacheLongest || c.longestSession.durationMs > statsCacheLongest.durationMs)) {
      statsCacheLongest = c.longestSession;
    }
    const tokensByDate = {};
    for (const t of c.dailyModelTokens) tokensByDate[t.date] = t.tokensByModel;
    const dates = new Set([...c.days.map((d) => d.date), ...Object.keys(tokensByDate)]);
    for (const date of dates) {
      if (days[date]) continue;
      const a = c.days.find((d) => d.date === date);
      const byModel = tokensByDate[date] ?? {};
      const day = emptyDay(date, 'stats-cache');
      day.messages = a?.messages ?? 0;
      day.sessions = a?.sessions ?? 0;
      day.toolCalls = a?.toolCalls ?? 0;
      day.tokensByModel = { ...byModel };
      day.tokens = sum(Object.values(byModel));
      days[date] = day;
    }
  }

  // 3. Prompt history fills what is still missing, and adds prompt hours
  //    to /stats cache days (which have no hours of their own).
  const seenHistory = new Set();
  const historySessions = {};
  const historyTimes = {}; // session -> prompt times on history days, for time spent
  for (const f of folders) {
    for (const h of f.history) {
      const key = `${h.ts}|${h.project}`;
      if (seenHistory.has(key)) continue; // same file read via two folders
      seenHistory.add(key);
      const date = dayKey(h.ts);
      let day = days[date];
      if (day && day.source === 'sessions') continue;
      if (!day) day = days[date] = emptyDay(date, 'history');
      day.hours[new Date(h.ts).getHours()]++;
      if (day.source === 'history') {
        day.prompts++;
        day.messages++;
        addWords(day.words, h.words);
        (historyTimes[h.sessionId ?? `${h.project}|${date}`] ??= []).push(h.ts);
        const project = resolve(h.project);
        if (project) day.projects[project] = (day.projects[project] ?? 0) + 1;
        (historySessions[date] ??= new Set()).add(h.sessionId ?? `${h.project}`);
        day.sessions = historySessions[date].size;
      }
    }
  }

  for (const ts of Object.values(historyTimes)) allocateActive(ts, days, 'history');

  // Meta from ~/.claude.json (dedupe by file: two folders may share one).
  const seenFiles = new Set();
  let firstStartTime = null;
  let numStartups = 0;
  const projectsEver = new Set();
  for (const f of folders) {
    const j = f.claudeJson;
    if (!j || seenFiles.has(j.file)) continue;
    seenFiles.add(j.file);
    if (j.firstStartTime && (!firstStartTime || j.firstStartTime < firstStartTime)) firstStartTime = j.firstStartTime;
    numStartups += j.numStartups;
    for (const p of Object.keys(j.projects)) {
      const root = resolve(p);
      if (root) projectsEver.add(root);
    }
  }
  for (const d of Object.values(days)) for (const p of Object.keys(d.projects)) projectsEver.add(p);

  return {
    days: sortByKey(days),
    sessions,
    meta: { firstStartTime, numStartups, projectsEver: [...projectsEver], statsCacheLastComputed, statsCacheLongest },
  };
}

/** Days and session summaries from session files only. */
export function buildDetailedDays(folders, resolve = makeProjectResolver(folders)) {
  const days = {};
  const sessions = {};
  const seenReplies = new Set();
  const daySessions = {};

  const times = {};
  const touch = (sid, project, ts, isPrompt) => {
    if (!sid) return;
    (times[sid] ??= []).push(ts);
    let s = sessions[sid];
    if (!s) s = sessions[sid] = { id: sid, project, start: ts, end: ts, activeMs: 0, prompts: 0, messages: 0 };
    if (ts < s.start) s.start = ts;
    if (ts > s.end) s.end = ts;
    if (ts <= s.start && project) s.project = project; // project = where the session began
    else if (!s.project && project) s.project = project;
    s.messages++;
    if (isPrompt) s.prompts++;
    const date = dayKey(ts);
    (daySessions[date] ??= new Set()).add(sid);
  };

  const costs = {};
  const limitTimes = [];
  for (const f of folders) {
    for (const file of f.sessions) {
      for (const p of file.prompts) {
        const pkey = `p|${p.sessionId}|${p.ts}`;
        if (seenReplies.has(pkey)) continue;
        seenReplies.add(pkey);
        const day = (days[dayKey(p.ts)] ??= emptyDay(dayKey(p.ts), 'sessions'));
        day.prompts++;
        day.messages++;
        day.hours[new Date(p.ts).getHours()]++;
        addWords(day.words, p.words);
        const project = resolve(p.project);
        if (project) day.projects[project] = (day.projects[project] ?? 0) + 1;
        touch(p.sessionId, project, p.ts, true);
      }
      for (const r of file.replies) {
        // The same session can be read twice if two folders overlap.
        const key = `${r.sessionId}|${r.ts}|${r.model}|${r.usage.output}`;
        if (seenReplies.has(key)) continue;
        seenReplies.add(key);
        const day = (days[dayKey(r.ts)] ??= emptyDay(dayKey(r.ts), 'sessions'));
        day.messages++;
        const t = r.usage.input + r.usage.output;
        day.tokens += t;
        day.cacheRead += r.usage.cacheRead;
        day.cacheWrite += r.usage.cacheWrite;
        if (r.model) day.tokensByModel[r.model] = (day.tokensByModel[r.model] ?? 0) + t;
        day.toolCalls += r.tools.length;
        for (const name of r.tools) day.tools[name] = (day.tools[name] ?? 0) + 1;
        for (const name of r.programs ?? []) day.programs[name] = (day.programs[name] ?? 0) + 1;
        addWords(day.words, r.words);
        const cost = replyCost(displayModelName(r.model), r.usage);
        if (cost) day.apiCost += cost;
        const project = resolve(r.project);
        if (project) day.projects[project] = (day.projects[project] ?? 0) + 1;
        touch(r.sessionId, project, r.ts, false);
      }
      for (const it of file.interruptions ?? []) {
        const ikey = `i|${it.sessionId}|${it.ts}`;
        if (seenReplies.has(ikey)) continue;
        seenReplies.add(ikey);
        (days[dayKey(it.ts)] ??= emptyDay(dayKey(it.ts), 'sessions')).interruptions++;
      }
      for (const it of file.limitHits ?? []) limitTimes.push(it);
      Object.assign(costs, file.costs);
    }
  }

  // A blocked person often retries, and every try writes another note: notes
  // less than an hour after a counted hit are the same hit.
  // A weekly note is counted even right after a 5-hour one, since it's a different limit.
  const last = { hour: -Infinity, weekly: -Infinity, any: -Infinity };
  for (const it of limitTimes.sort((a, b) => a.ts - b.ts)) {
    const kind = it.kind ?? 'any';
    const recent = Math.max(last[kind], kind === 'any' ? Math.max(last.hour, last.weekly) : last.any);
    if (it.ts - recent < HOUR_MS) continue;
    last[kind] = it.ts;
    const day = (days[dayKey(it.ts)] ??= emptyDay(dayKey(it.ts), 'sessions'));
    day.limitHits = (day.limitHits ?? 0) + 1;
    if (it.kind === 'hour') day.limitHitsHour = (day.limitHitsHour ?? 0) + 1;
    if (it.kind === 'weekly') day.limitHitsWeekly = (day.limitHitsWeekly ?? 0) + 1;
  }

  // Lines added/removed belong to the day the session started.
  for (const [sid, c] of Object.entries(costs)) {
    const start = sessions[sid]?.start ?? c.startTime;
    if (start == null) continue;
    const day = (days[dayKey(start)] ??= emptyDay(dayKey(start), 'sessions'));
    day.linesAdded += c.linesAdded;
    day.linesRemoved += c.linesRemoved;
  }
  for (const [date, set] of Object.entries(daySessions)) days[date].sessions = set.size;
  for (const [sid, ts] of Object.entries(times)) {
    sessions[sid].activeMs = activeTime(ts);
    allocateActive(ts, days, 'sessions');
  }

  return { days, sessions };
}

/** @returns {Day} */
export function emptyDay(date, source) {
  return {
    date, source, prompts: 0, messages: 0, sessions: 0, toolCalls: 0,
    tokens: 0, cacheRead: 0, cacheWrite: 0, tokensByModel: {}, tools: {},
    hours: new Array(24).fill(0), projects: {}, linesAdded: 0, linesRemoved: 0,
    activeMs: 0, interruptions: 0, limitHits: 0, limitHitsHour: 0, limitHitsWeekly: 0, words: emptyWords(), programs: {}, apiCost: 0,
  };
}

/** Add a session's active time to the days it happened on (each gap counts on the day it ends). */
function allocateActive(timestamps, days, source) {
  const ts = [...timestamps].sort((a, b) => a - b);
  for (let i = 1; i < ts.length; i++) {
    const gap = ts[i] - ts[i - 1];
    if (gap > IDLE_MS) continue;
    const day = days[dayKey(ts[i])];
    if (day && day.source === source) day.activeMs = (day.activeMs ?? 0) + gap;
  }
}

/** Local calendar date for a timestamp. */
export function dayKey(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const sum = (xs) => xs.reduce((a, b) => a + b, 0);
function sortByKey(o) {
  return Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

const IDLE_MS = 30 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

/**
 * Time actually spent in a session: add up the gaps between messages,
 * skipping breaks longer than 30 minutes. Sessions can be resumed days or
 * weeks later, so first-to-last message time is meaningless.
 */
export function activeTime(timestamps) {
  const ts = [...timestamps].sort((a, b) => a - b);
  let total = 0;
  for (let i = 1; i < ts.length; i++) {
    const gap = ts[i] - ts[i - 1];
    if (gap <= IDLE_MS) total += gap;
  }
  return total;
}

/**
 * Map any working folder to its project's main folder.
 *
 * Claude moves into subfolders during a session (src/, Assets/Scripts/…), and
 * the same folder can be written as C:\x or c:/x. Known main folders come from
 * ~/.claude.json, prompt history and where each session began; any folder is
 * mapped to the longest known main folder that contains it.
 * The desktop app's temporary "no folder" workspaces are not projects (null).
 */
export function makeProjectResolver(folders) {
  const roots = new Map(); // key -> display path
  const add = (p) => {
    if (!p || isScratch(p)) return;
    const k = pathKey(p);
    if (!roots.has(k)) roots.set(k, displayPath(p));
  };
  for (const f of folders) {
    for (const p of Object.keys(f.claudeJson?.projects ?? {})) add(p);
    for (const h of f.history) add(h.project);
    for (const file of f.sessions) {
      const first = {};
      for (const e of [...file.prompts, ...file.replies]) {
        if (!e.sessionId || !e.project) continue;
        if (!first[e.sessionId] || e.ts < first[e.sessionId].ts) first[e.sessionId] = e;
      }
      for (const e of Object.values(first)) add(e.project);
    }
  }
  const keys = [...roots.keys()].sort((a, b) => b.length - a.length); // longest first
  const cache = new Map();
  return (p) => {
    if (!p || isScratch(p)) return null;
    if (cache.has(p)) return cache.get(p);
    const k = pathKey(p);
    const hit = keys.find((root) => k === root || k.startsWith(root + '/'));
    const result = hit ? roots.get(hit) : displayPath(p);
    cache.set(p, result);
    return result;
  };
}

/** Forward slashes, no trailing slash, upper-case drive letter. */
export function displayPath(p) {
  let s = p.replace(/\\/g, '/').replace(/\/+$/, '');
  if (/^[a-z]:/.test(s)) s = s[0].toUpperCase() + s.slice(1);
  return s || p;
}

/** Comparison key: Windows paths are case-insensitive. */
function pathKey(p) {
  const s = displayPath(p);
  return /^[A-Za-z]:/.test(s) ? s.toLowerCase() : s;
}

const isScratch = (p) => /[\\/]scratch-workspaces[\\/]/i.test(p);
