import { dayKey } from './merge.js';
import { pickPersonality } from './personality.js';
import { emptyWords, addWords } from './words.js';

/**
 * Turn merged days into the stats shown on the page and card.
 * Pure function: same input, same output.
 *
 * @param {import('./merge.js').Merged} merged
 * @param {{ since?: string, until?: string, hideProjects?: boolean, top?: number, today?: string, words?: boolean }} [opts]
 *        since / until are inclusive YYYY-MM-DD dates; today caps the range for "1 day in N";
 *        words: false leaves out the polite-word counts
 */
export function computeStats(merged, { since = '0000-00-00', until = '9999-99-99', hideProjects = false, top = 5, today = dayKey(Date.now()), words: showWords = true } = {}) {
  const inRange = (date) => date >= since && date <= until;
  const days = Object.values(merged.days).filter((d) => inRange(d.date) && (d.messages > 0 || d.prompts > 0));

  const totals = { sessions: 0, prompts: 0, messages: 0, tokens: 0, cacheRead: 0, toolCalls: 0, linesAdded: 0, linesRemoved: 0, activeMs: 0, interruptions: 0, limitHits: 0, limitHitsHour: 0, limitHitsWeekly: 0 };
  let limitWorstDay = null;
  const words = emptyWords();
  let timedDays = 0;
  let wordDays = 0;
  let lateNights = 0;
  const hours = new Array(24).fill(0);
  const tools = {};
  const programs = {};
  let apiCost = 0;
  let pricedDays = 0;
  const holidays = [];
  const activity = {};
  const projects = {};
  const models = {};
  const months = {};
  const sources = { sessions: 0, 'stats-cache': 0, history: 0 };
  let weekdayMessages = 0;
  let weekendMessages = 0;
  let busiestDay = null;

  for (const d of days) {
    sources[d.source]++;
    totals.prompts += d.prompts;
    totals.messages += d.messages;
    totals.tokens += d.tokens;
    totals.cacheRead += d.cacheRead;
    totals.toolCalls += d.toolCalls;
    totals.linesAdded += d.linesAdded;
    totals.linesRemoved += d.linesRemoved;
    totals.activeMs += d.activeMs ?? 0;
    totals.interruptions += d.interruptions ?? 0;
    totals.limitHits += d.limitHits ?? 0;
    totals.limitHitsHour += d.limitHitsHour ?? 0;
    totals.limitHitsWeekly += d.limitHitsWeekly ?? 0;
    if ((d.limitHits ?? 0) > (limitWorstDay?.hits ?? 0)) limitWorstDay = { date: d.date, hits: d.limitHits };
    if (d.source !== 'stats-cache') timedDays++;
    if (d.words && d.words.total > 0) { wordDays++; addWords(words, d.words); }
    if (d.hours[0] + d.hours[1] + d.hours[2] + d.hours[3] + d.hours[4] > 0) lateNights++;
    if (d.source !== 'sessions') totals.sessions += d.sessions;
    d.hours.forEach((n, h) => (hours[h] += n));
    for (const [name, n] of Object.entries(d.tools)) {
      const shown = displayToolName(name);
      if (shown) tools[shown] = (tools[shown] ?? 0) + n;
    }
    for (const [p, n] of Object.entries(d.projects)) projects[p] = (projects[p] ?? 0) + n;
    for (const [name, n] of Object.entries(d.programs ?? {})) programs[name] = (programs[name] ?? 0) + n;
    if (d.apiCost > 0) { apiCost += d.apiCost; pricedDays++; }
    const holiday = HOLIDAYS[d.date.slice(5)];
    if (holiday) holidays.push({ name: holiday, date: d.date, messages: d.messages });
    activity[d.date] = d.messages;
    for (const [m, n] of Object.entries(d.tokensByModel)) {
      const shown = displayModelName(m);
      if (shown) models[shown] = (models[shown] ?? 0) + n;
    }
    const month = d.date.slice(0, 7);
    months[month] = (months[month] ?? 0) + d.messages;
    const dow = new Date(`${d.date}T12:00:00`).getDay();
    if (dow === 0 || dow === 6) weekendMessages += d.messages;
    else weekdayMessages += d.messages;
    if (!busiestDay || d.messages > busiestDay.messages) busiestDay = { date: d.date, messages: d.messages };
  }

  // Detailed sessions are counted once each, by the day they started.
  const sessionList = Object.values(merged.sessions).filter((s) => inRange(dayKey(s.start)));
  totals.sessions += sessionList.length;

  // Project names: folder name only, or "Project A, B…" when hidden.
  const projectRank = Object.entries(projects).sort((a, b) => b[1] - a[1]);
  const projectName = new Map(projectRank.map(([p], i) => [p, hideProjects ? `Project ${letters(i)}` : folderName(p)]));
  if (!hideProjects) {
    // Two different folders with the same name: show "parent/name" for both.
    const counts = {};
    for (const name of projectName.values()) counts[name] = (counts[name] ?? 0) + 1;
    for (const [p, name] of projectName) if (counts[name] > 1) projectName.set(p, folderName(p, 2));
  }

  let longestSession = null;
  for (const s of sessionList) {
    const durationMs = s.activeMs ?? 0;
    if (!longestSession || durationMs > longestSession.durationMs) {
      longestSession = {
        durationMs, messages: s.messages, date: dayKey(s.start),
        project: s.project ? projectName.get(s.project) ?? (hideProjects ? 'Project ?' : folderName(s.project)) : null,
      };
    }
  }

  const activeDates = days.map((d) => d.date).sort();
  const totalHours = hours.reduce((a, b) => a + b, 0);
  const favoriteHour = totalHours ? hours.indexOf(Math.max(...hours)) : null;
  const night = [22, 23, 0, 1, 2, 3, 4].reduce((a, h) => a + hours[h], 0);
  const busiestMonthEntry = Object.entries(months).sort((a, b) => b[1] - a[1])[0];
  const detailedDates = days.filter((d) => d.source === 'sessions').map((d) => d.date).sort();
  // Calendar days the range covers so far (for "about 1 day in N").
  const spanStart = since !== '0000-00-00' ? since : activeDates[0];
  const spanEnd = [until, today].sort()[0];
  const rangeDays = spanStart && spanEnd >= spanStart ? daysBetween(spanStart, spanEnd) + 1 : activeDates.length;

  const stats = {
    range: { since: since === '0000-00-00' ? null : since, until: until === '9999-99-99' ? null : until },
    coverage: {
      daysWithData: days.length,
      firstDate: activeDates[0] ?? null,
      lastDate: activeDates.at(-1) ?? null,
      detailedDays: detailedDates.length,
      detailedFrom: detailedDates[0] ?? null,
      sources,
    },
    totals,
    daysActive: activeDates.length,
    rangeDays,
    timedDays,
    projectsInRange: projectRank.length,
    replies: Math.max(0, totals.messages - totals.prompts),
    lateNights,
    words: showWords && wordDays ? { ...words, days: wordDays } : null,
    longestStreak: longestStreak(activeDates),
    busiestDay,
    busiestMonth: busiestMonthEntry ? { month: busiestMonthEntry[0], messages: busiestMonthEntry[1] } : null,
    hours,
    favoriteHour,
    hourLabel: hourLabel(favoriteHour),
    nightShare: totalHours ? night / totalHours : 0,
    weekend: {
      weekdayMessages,
      weekendMessages,
      weekendShare: totals.messages ? weekendMessages / totals.messages : 0,
    },
    longestSession,
    toolCounts: Object.fromEntries(topN(tools, Infinity)),
    topTools: topN(tools, top).map(([name, count]) => ({ name, count })),
    topProjects: projectRank.slice(0, top).map(([p, messages]) => ({ name: projectName.get(p), messages })),
    topModels: topN(models, top).map(([name, tokens]) => ({ name, tokens })),
    topPrograms: topN(programs, top).map(([name, count]) => ({ name, count })),
    apiCost: apiCost > 0 ? { usd: apiCost, days: pricedDays } : null,
    holidays,
    limitWorstDay,
    activity,
    firstEver: merged.meta.firstStartTime ? dayKey(Date.parse(merged.meta.firstStartTime)) : activeDates[0] ?? null,
    projectsEver: merged.meta.projectsEver.length,
    numStartups: merged.meta.numStartups,
  };
  stats.personality = pickPersonality(stats);
  return stats;
}

// Days worth a mention when you spent them with Claude (month-day).
const HOLIDAYS = {
  '01-01': "New Year's Day",
  '02-14': "Valentine's Day",
  '10-31': 'Halloween',
  '12-24': 'Christmas Eve',
  '12-25': 'Christmas Day',
  '12-31': "New Year's Eve",
};

/** Longest run of consecutive dates. Dates must be sorted YYYY-MM-DD. */
export function longestStreak(dates) {
  let best = null;
  let start = null;
  let prev = null;
  let len = 0;
  for (const date of dates) {
    if (prev && nextDay(prev) === date) len++;
    else {
      start = date;
      len = 1;
    }
    if (!best || len > best.days) best = { days: len, start, end: date };
    prev = date;
  }
  return best;
}

function daysBetween(a, b) {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);
}

function nextDay(date) {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + 1);
  return dayKey(d.getTime());
}

/**
 * Friendly tool names. MCP tools are grouped by server ("unityMCP (MCP)").
 * The desktop app's own plumbing (mcp__ccd_*) is hidden: the person didn't choose those.
 */
export function displayToolName(name) {
  if (!name.startsWith('mcp__')) return name;
  const server = name.split('__')[1] ?? '';
  if (!server || server.startsWith('ccd_')) return null;
  if (server === 'Claude_Browser') return 'Browser';
  return `${server} (MCP)`;
}

/** "claude-opus-5-5" -> "Opus 5.5", "claude-haiku-4-5-20251001" -> "Haiku 4.5", "claude-3-5-sonnet-…" -> "Sonnet 3.5". */
export function displayModelName(id) {
  if (!id || id.startsWith('<')) return null;
  const modern = id.match(/^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?$/);
  if (modern) return `${cap(modern[1])} ${modern[2]}${modern[3] ? `.${modern[3]}` : ''}`;
  const old = id.match(/^claude-(\d+)(?:-(\d+))?-([a-z]+)/);
  if (old) return `${cap(old[3])} ${old[1]}${old[2] ? `.${old[2]}` : ''}`;
  return id;
}

export function hourLabel(h) {
  if (h == null) return null;
  if (h >= 22 || h <= 4) return 'Night Owl';
  if (h <= 7) return 'Early Bird';
  if (h <= 11) return 'Morning Person';
  if (h <= 16) return 'Afternoon Coder';
  return 'Evening Builder';
}

/** Last part (or last `depth` parts) of a folder path, Windows or POSIX. */
export function folderName(p, depth = 1) {
  const parts = p.split(/[\\/]+/).filter(Boolean);
  return parts.length ? parts.slice(-depth).join('/') : p;
}

function letters(i) {
  let s = '';
  do {
    s = String.fromCharCode(65 + (i % 26)) + s;
    i = Math.floor(i / 26) - 1;
  } while (i >= 0);
  return s;
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const topN = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, n);
