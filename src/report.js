import fs from 'node:fs';
import { fmt, compact, duration, hour12, monthName, longDate, shortDate, titleFor, coverageNote } from './summary.js';
import { estimateFootprint, FOOTPRINT_SOURCES, CUP_ML } from './footprint.js';
import { PRICES_CHECKED, PRICES_URL } from './prices.js';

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
    first: s.firstEver ? started(s, year) : null,
    glance: glance(s, year),
    lateNights: s.lateNights,
    pages: s.totals.linesAdded >= 100 ? fmt(Math.round(s.totals.linesAdded / LINES_PER_PAGE)) : null,
    manners: manners(s),
    habits: habits(s),
    footprint: footprint(s.replies),
    bill: bill(s),
    limits: limits(s),
    programs: s.topPrograms?.length ? programs(s.topPrograms) : null,
    holidays: (s.holidays ?? []).map((x) => ({ name: x.name, date: longDate(x.date), messages: fmt(x.messages) })),
    activity: s.activity ?? {},
    numbers: {
      tokens: compact(s.totals.tokens),
      tokensFull: fmt(s.totals.tokens),
      sessions: fmt(s.totals.sessions),
      prompts: fmt(s.totals.prompts),
      daysActive: fmt(s.daysActive),
      cacheRead: s.totals.cacheRead ? compact(s.totals.cacheRead) : null,
      cacheReadFull: fmt(s.totals.cacheRead || 0),
      // How many times over Claude re-read what you two wrote.
      rereadTimes: s.totals.tokens && s.totals.cacheRead / s.totals.tokens >= 2 ? fmt(Math.round(s.totals.cacheRead / s.totals.tokens)) : null,
      books: books(s.totals.tokens),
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

// Rough sizes for the fun comparisons.
const WAR_AND_PEACE_TOKENS = 780_000; // about 587,000 words
const NOVEL_WORDS = 90_000;
const LINES_PER_PAGE = 50;
const MOVIE_HOURS = 2;
// A cup of chai is ₹10. Converted at the USD/INR mid-market rate on the date below.
const CHAI = { inr: 10, inrPerUsd: 92.35, rateDate: '2026-12-20', rateUrl: 'https://www.xe.com/currencyconverter/convert/?Amount=1&From=USD&To=INR' };
const ORDINAL = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "Where it started": all-time facts, worded by whether that was before this range. */
function started(s, year) {
  const before = Boolean(s.range.since && s.firstEver < s.range.since);
  const years = year && before ? Number(year) - Number(s.firstEver.slice(0, 4)) + 1 : null;
  return {
    date: longDate(s.firstEver),
    monthYear: `${MONTH_NAMES[Number(s.firstEver.slice(5, 7)) - 1]} ${s.firstEver.slice(0, 4)}`,
    before,
    togetherText: years && years >= 2 ? `This is your ${ORDINAL[years] ?? `${years}th`} year together.` : null,
    projects: fmt(s.projectsEver),
    startups: fmt(s.numStartups),
  };
}

/** "Your 2026 at a glance": time spent and how often, in context. */
function glance(s, year) {
  if (!s.daysActive) return null;
  const hours = s.totals.activeMs / 3_600_000;
  let often;
  if (s.daysActive * 1.2 >= s.rangeDays) often = 'almost every day';
  else if (s.daysActive * 2 >= s.rangeDays) often = 'more than half of all days';
  else often = `about 1 day in ${Math.round(s.rangeDays / s.daysActive)}`;
  const movies = Math.round(hours / MOVIE_HOURS);
  return {
    heading: year ? `Your ${year} at a glance` : 'At a glance',
    time: hours >= 1 ? fmt(Math.round(hours)) : s.totals.activeMs > 0 ? duration(s.totals.activeMs) : null,
    timeUnit: hours >= 1 ? (Math.round(hours) === 1 ? 'hour' : 'hours') : '',
    days: fmt(s.daysActive),
    sessions: fmt(s.totals.sessions),
    projects: s.projectsInRange ? fmt(s.projectsInRange) : null,
    often,
    movies: movies >= 2 ? fmt(movies) : null,
    partial: s.timedDays < s.daysActive
      ? `Time is counted on the ${fmt(s.timedDays)} of your ${fmt(s.daysActive)} days that still have timestamps.`
      : null,
  };
}

function books(tokens) {
  const copies = tokens / WAR_AND_PEACE_TOKENS;
  if (copies >= 1.5) return `about ${fmt(Math.round(copies))} copies of War and Peace`;
  if (copies >= 0.75) return 'about one copy of War and Peace';
  if (copies >= 0.05) return `about ${Math.round(copies * 100)}% of War and Peace`;
  return null;
}

/** Polite-word counts and interruptions, with a verdict. */
function manners(s) {
  const w = s.words;
  const stops = s.totals.interruptions;
  if (!w && !stops) return null;
  let verdict = null;
  if (w) {
    const rate = s.totals.prompts ? w.please / s.totals.prompts : 0;
    if (rate >= 0.25) verdict = 'Claude feels very appreciated.';
    else if (rate >= 0.08) verdict = 'Polite, but never over the top.';
    else if (w.please > 0) verdict = 'You save your pleases for special occasions.';
    else verdict = "Not a single please. Claude didn't take it personally.";
  }
  const novels = w ? w.total / NOVEL_WORDS : 0;
  return {
    please: w ? fmt(w.please) : null,
    thanks: w ? fmt(w.thanks) : null,
    sorry: w ? w.sorry : 0,
    verdict,
    typed: w && w.total ? fmt(w.total) : null,
    typedLike: !w ? null : novels >= 1.5 ? `about ${fmt(Math.round(novels))} novels` : novels >= 0.75 ? 'about a novel' : novels >= 0.1 ? `about ${Math.round(novels * 100)}% of a novel` : null,
    interruptions: stops ? fmt(stops) : null,
    interruptQuip: stops >= 50 ? "It's fine. It's used to it." : null,
  };
}

/** "Your habits": what you typed (and what Claude said back), as counts. */
function habits(s) {
  const w = s.words;
  if (!w) return null;
  const n = (k) => w[k] ?? 0;
  const items = [];
  if (n('goOn')) items.push({ label: 'Times you just said "go on"', value: fmt(n('goOn')), sub: 'or "continue", "yes", "ok", "do it"…' });
  if (n('stillBroken')) items.push({ label: '"It still doesn\'t work"', value: fmt(n('stillBroken')), sub: n('stillBroken') >= 20 ? 'Claude believed you every time.' : 'And then it did.' });
  if (n('yells')) items.push({ label: 'Prompts in ALL CAPS', value: fmt(n('yells')), sub: 'Claude heard you the first time.' });
  if (n('swears')) items.push({ label: 'Swear words', value: fmt(n('swears')), sub: 'Claude forgave you. Every time.' });
  const ratio = n('total') >= 50 && n('claudeWords') ? Math.round(n('claudeWords') / n('total')) : 0;
  if (!n('absolutelyRight') && !items.length && ratio < 2) return null;
  return {
    absolutelyRight: n('absolutelyRight') ? fmt(n('absolutelyRight')) : null,
    rightQuip: n('absolutelyRight') >= 50 ? 'You were right about some of those.'
      : n('absolutelyRight') === 1 ? 'Once. You must have been very right.'
      : n('absolutelyRight') ? 'It meant it most of the time.' : null,
    items,
    ratio: ratio >= 2 ? fmt(ratio) : null,
    clean: !n('swears') && !n('yells'),
  };
}

/** Times a usage limit was hit, and the worst day. Not a word count, so it shows with --no-words too. */
function limits(s) {
  const hits = s.totals?.limitHits ?? 0;
  if (!hits) return null;
  const worst = s.limitWorstDay;
  const hour = s.totals.limitHitsHour ?? 0, weekly = s.totals.limitHitsWeekly ?? 0;
  return {
    hits: fmt(hits),
    once: hits === 1,
    // Only split when the notes said which limit; older ones don't.
    hour: hour || weekly ? fmt(hour) : null,
    weekly: hour || weekly ? fmt(weekly) : null,
    weeklyQuip: weekly >= 3 ? 'Whole weeks of Claude, used up early. Repeatedly.'
      : weekly ? 'A whole week of Claude, used up early.' : 'Never ran out a whole week. Restraint.',
    hourQuip: hour >= 10 ? 'Back in a few hours. Every time.' : hour ? 'Back in a few hours.' : 'Never once.',
    quip: hits === 1 ? 'Just once. Claude needed a nap.'
      : hits >= 25 ? 'At this point the limit should be paying you rent.'
      : hits >= 10 ? 'You and Claude both needed a break. Claude admitted it first.'
      : 'Even Claude needs a break sometimes.',
    worstDay: worst && worst.hits >= 2 ? { date: longDate(worst.date), hits: fmt(worst.hits) } : null,
  };
}

/** How long the chai would last at two cups a day. */
function chaiTime(cups) {
  const days = cups / 2;
  if (days >= 730) return `${fmtNum(days / 365)} years`;
  if (days >= 60) return `${Math.round(days / 30)} months`;
  if (days >= 2) return `${Math.round(days)} days`;
  return null;
}

/** What the tokens would have cost at Claude API list prices. */
function bill(s) {
  const c = s.apiCost;
  if (!c || c.usd < 1) return null;
  const inr = c.usd * CHAI.inrPerUsd;
  const chai = Math.round(inr / CHAI.inr);
  return {
    usd: '$' + (c.usd >= 100 ? fmt(Math.round(c.usd)) : c.usd.toFixed(2)),
    days: fmt(c.days),
    allDays: c.days >= s.daysActive,
    chai: chai >= 2 ? fmt(chai) : null,
    rupees: '₹' + fmt(Math.round(inr)),
    chaiTime: chaiTime(chai),
    chaiPrice: `₹${CHAI.inr}`,
    chaiUsd: '$' + (CHAI.inr / CHAI.inrPerUsd).toFixed(2),
    rate: `₹${CHAI.inrPerUsd}`,
    rateDate: longDate(CHAI.rateDate),
    rateUrl: CHAI.rateUrl,
    checked: longDate(PRICES_CHECKED),
    url: PRICES_URL,
  };
}

/** Programs Claude ran with Bash, with a quip for the top one. */
function programs(list) {
  const quips = {
    git: 'It takes version control very seriously.',
    'git status': 'It just wanted to know how things were going.',
    'git diff': 'It likes to double-check its work.',
    'git add': 'Commitment issues? Not Claude.',
    'npm test': 'Tested more often than most people drink water.',
    'npm run': 'Always running something.',
    grep: 'Always looking for something.',
    ls: 'It liked to look around first.',
    python: 'A Python person, apparently.',
    node: 'Node, all the way down.',
    cat: 'It read a lot of files out loud.',
    echo: 'It talks to itself sometimes.',
    sleep: 'It needed the occasional nap.',
    head: 'It only ever read the first few lines.',
  };
  return {
    items: list.slice(0, 3).map((p) => ({ name: p.name, value: fmt(p.count) })),
    quip: quips[list[0].name] ?? null,
  };
}

/** Water and carbon as a range (see footprint.js for where the numbers come from). */
function footprint(replies) {
  const f = estimateFootprint(replies);
  if (!f) return null;
  const litres = (l) => (l < 1 ? `${fmt(Math.max(1, Math.round(l * 1000)))} mL` : `${fmtNum(l)} L`);
  const kg = (k) => (k < 1 ? `${fmt(Math.max(1, Math.round(k * 1000)))} g` : `${fmtNum(k)} kg`);
  const cups = Math.round((f.water[1] * 1000) / CUP_ML);
  const km = Math.round((f.co2[1] * 1000) / FOOTPRINT_SOURCES.car.co2gPerKm);
  return {
    replies: fmt(replies),
    water: [litres(f.water[0]), litres(f.water[1])],
    co2: [kg(f.co2[0]), kg(f.co2[1])],
    cups: cups >= 1 ? fmt(cups) : null,
    km: km >= 1 ? fmt(km) : null,
    // How high the water rises on the slide (share of the screen): more water, higher, but never over 60%.
    level: Math.round(Math.min(0.6, 0.18 + Math.log10(f.water[1] + 1) * 0.12) * 100) / 100,
    sources: Object.values(FOOTPRINT_SOURCES).map(({ label, url }) => ({ label, url })),
  };
}
const fmtNum = (x) => (x >= 100 ? fmt(Math.round(x)) : x >= 10 ? x.toFixed(0) : x.toFixed(1).replace(/\.0$/, ''));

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
