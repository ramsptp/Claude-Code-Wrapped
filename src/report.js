import fs from 'node:fs';
import { fmt, compact, duration, hour12, monthName, longDate, shortDate, titleFor, coverageNote } from './summary.js';

const TEMPLATE = new URL('./template.html', import.meta.url);
const PLACEHOLDER = '/*__VIEW__*/null';
const FONTS_PLACEHOLDER = '/*__FONTS__*/';
const FONTS_DIR = new URL('./fonts/', import.meta.url);
export const STYLES = ['zine', 'parchment', 'ember', 'telemetry'];

// Open-licence fonts (SIL OFL 1.1, see fonts/LICENSE.txt), embedded so the
// page still loads nothing from the internet.
const FONTS = [
  ['Bricolage Grotesque', '400 800', 'bricolage-grotesque-400-800.woff2'],
  ['DM Serif Text', '400', 'dm-serif-text-400.woff2'],
  ['DM Mono', '400', 'dm-mono-400.woff2'],
  ['DM Mono', '500', 'dm-mono-500.woff2'],
  ['Newsreader', '400 600', 'newsreader-400-600.woff2'],
  ['Lato', '400', 'lato-400.woff2'],
  ['Lato', '700', 'lato-700.woff2'],
  ['Spline Sans Mono', '400 600', 'spline-sans-mono-400-600.woff2'],
  ['Space Grotesk', '400 700', 'space-grotesk-400-700.woff2'],
  ['Space Mono', '400', 'space-mono-400.woff2'],
  ['Space Mono', '700', 'space-mono-700.woff2'],
];

let fontCss;
export function fontFaces() {
  fontCss ??= FONTS.map(([family, weight, file]) => {
    const data = fs.readFileSync(new URL(file, FONTS_DIR)).toString('base64');
    return `@font-face { font-family: "${family}"; font-weight: ${weight}; font-style: normal; font-display: block; src: url(data:font/woff2;base64,${data}) format("woff2"); }`;
  }).join('\n');
  return fontCss;
}
export const REPO_URL = 'https://github.com/ramsptp/Claude-Code-Wrapped';

/**
 * Build the self-contained HTML report: the template plus the stats, already
 * formatted. The page makes no network requests and loads nothing external.
 *
 * @param {ReturnType<typeof import('./stats.js').computeStats>} stats
 * @param {{ now?: Date, style?: string | null }} [opts] style: the style to open in; without it the page
 *   uses the reader's last choice, or the zine style.
 * @returns {string}
 */
export function buildReport(stats, { now = new Date(), style = null } = {}) {
  if (style != null && !STYLES.includes(style)) throw new Error(`Unknown style "${style}". Pick one of: ${STYLES.join(', ')}`);
  const template = fs.readFileSync(TEMPLATE, 'utf8');
  if (!template.includes(PLACEHOLDER)) throw new Error('template.html is missing its data placeholder');
  if (!template.includes(FONTS_PLACEHOLDER)) throw new Error('template.html is missing its fonts placeholder');
  return template
    .replace(FONTS_PLACEHOLDER, () => fontFaces())
    .replace(PLACEHOLDER, () => safeJson({ ...buildView(stats, now), style }));
}

/** Everything the page shows, as ready-to-print strings and plain numbers. */
export function buildView(s, now = new Date()) {
  // Only a whole calendar year gets "2026" in titles and the card.
  const year = /^Your \d{4} /.test(titleFor(s.range)) ? s.range.since.slice(0, 4) : null;
  const max = (xs, key) => Math.max(1, ...xs.map((x) => x[key]));
  const tools = s.topTools;
  const projects = s.topProjects;
  const models = s.topModels;
  const hoursTotal = s.hours.reduce((a, b) => a + b, 0);
  const weekTotal = s.weekend.weekdayMessages + s.weekend.weekendMessages;

  return {
    title: titleFor(s.range),
    year,
    empty: !s.daysActive,
    coverage: coverageNote(s.coverage),
    rangeText: s.coverage.firstDate ? `${shortDate(s.coverage.firstDate)} – ${shortDate(s.coverage.lastDate)}` : '',
    first: s.firstEver ? { date: longDate(s.firstEver), projects: fmt(s.projectsEver), startups: fmt(s.numStartups) } : null,
    numbers: {
      tokens: compact(s.totals.tokens),
      tokensFull: fmt(s.totals.tokens),
      sessions: fmt(s.totals.sessions),
      prompts: fmt(s.totals.prompts),
      daysActive: fmt(s.daysActive),
      cacheRead: s.totals.cacheRead ? compact(s.totals.cacheRead) : null,
    },
    rhythm: s.favoriteHour == null ? null : {
      favorite: hour12(s.favoriteHour),
      label: s.hourLabel,
      hours: s.hours.map((n, h) => ({ hour: hour12(h), count: n, share: hoursTotal ? n / hoursTotal : 0 })),
      favoriteIndex: s.favoriteHour,
      max: Math.max(1, ...s.hours),
      weekend: weekTotal ? {
        weekdayPct: Math.round((s.weekend.weekdayMessages / weekTotal) * 100),
        weekendPct: 100 - Math.round((s.weekend.weekdayMessages / weekTotal) * 100),
      } : null,
    },
    streak: s.longestStreak ? {
      days: fmt(s.longestStreak.days),
      plural: s.longestStreak.days !== 1,
      range: s.longestStreak.days > 1 ? `${shortDate(s.longestStreak.start)} – ${shortDate(s.longestStreak.end)}` : shortDate(s.longestStreak.start),
      busiestMonth: s.busiestMonth ? monthName(s.busiestMonth.month) : null,
      busiestDay: s.busiestDay ? { date: longDate(s.busiestDay.date), messages: fmt(s.busiestDay.messages) } : null,
    } : null,
    tools: tools.length ? tools.map((t) => ({ name: t.name, value: fmt(t.count), pct: t.count / max(tools, 'count') })) : null,
    projects: projects.length ? projects.map((p) => ({ name: p.name, value: fmt(p.messages), pct: p.messages / max(projects, 'messages') })) : null,
    models: models.length ? models.map((m) => ({ name: m.name, value: compact(m.tokens), pct: m.tokens / max(models, 'tokens') })) : null,
    session: s.longestSession && s.longestSession.durationMs > 0 ? {
      duration: duration(s.longestSession.durationMs),
      date: longDate(s.longestSession.date),
      project: s.longestSession.project,
      messages: fmt(s.longestSession.messages),
    } : null,
    lines: s.totals.linesAdded || s.totals.linesRemoved ? { added: fmt(s.totals.linesAdded), removed: fmt(s.totals.linesRemoved) } : null,
    personality: s.personality,
    card: buildCard(s, year),
    detailedOnly: s.coverage.detailedDays < s.coverage.daysWithData,
    repoUrl: REPO_URL,
    generated: longDate(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`),
  };
}

/**
 * What goes on the share card: the personality and six stats.
 * It never shows project names, so it is safe to post as-is.
 */
export function buildCard(s, year) {
  const stats = [
    ['Tokens', compact(s.totals.tokens)],
    ['Sessions', fmt(s.totals.sessions)],
    ['Days active', fmt(s.daysActive)],
  ];
  if (s.longestStreak) stats.push(['Longest streak', `${fmt(s.longestStreak.days)} day${s.longestStreak.days === 1 ? '' : 's'}`]);
  if (s.favoriteHour != null) stats.push(['Favorite hour', hour12(s.favoriteHour)]);
  if (s.topTools[0]) stats.push(['Top tool', s.topTools[0].name]);
  else if (s.totals.prompts) stats.push(['Prompts', fmt(s.totals.prompts)]);
  return {
    kicker: year ? `Claude Code Wrapped ${year}` : 'Claude Code Wrapped',
    title: year ? `My ${year} with Claude Code` : 'My Claude Code Wrapped',
    stats: stats.slice(0, 6),
    cta: 'Get yours: npx wrappedclaudecode',
    url: REPO_URL.replace(/^https:\/\//, ''),
    filename: `claude-code-wrapped-${year ?? 'card'}.png`,
  };
}

/** JSON that is safe inside a <script> tag (folder names can contain anything). */
export function safeJson(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/[\u2028\u2029]/g, (c) => (c === '\u2028' ? '\\u2028' : '\\u2029'));
}
