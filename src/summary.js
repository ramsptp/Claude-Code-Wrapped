/**
 * Plain-text summary of the stats for the terminal.
 * @param {ReturnType<typeof import('./stats.js').computeStats>} s
 * @param {{ color?: boolean }} [opts]
 */
export function formatSummary(s, { color = false } = {}) {
  const b = (t) => (color ? `\x1b[1m${t}\x1b[22m` : t);
  const dim = (t) => (color ? `\x1b[2m${t}\x1b[22m` : t);
  const accent = (t) => (color ? `\x1b[38;5;209m${t}\x1b[39m` : t);

  if (!s.daysActive) return 'No Claude Code activity found in this date range.';

  const lines = [];
  const title = titleFor(s.range);
  lines.push('', accent(b(`  ✦ ${title} ✦`)), '');

  const row = (label, value) => lines.push(`  ${dim(label.padEnd(18))}${b(value)}`);
  row('Sessions', fmt(s.totals.sessions));
  row('Prompts', fmt(s.totals.prompts));
  row('Tokens', compact(s.totals.tokens));
  row('Days active', fmt(s.daysActive));
  if (s.totals.activeMs > 0) row('Time spent', duration(s.totals.activeMs));
  if (s.projectsInRange) row('Projects', fmt(s.projectsInRange));
  if (s.longestStreak) row('Longest streak', `${s.longestStreak.days} day${s.longestStreak.days === 1 ? '' : 's'}`);
  if (s.busiestMonth) row('Busiest month', monthName(s.busiestMonth.month));
  if (s.favoriteHour != null) row('Favorite hour', `${hour12(s.favoriteHour)} (${s.hourLabel})`);
  if (s.longestSession) row('Longest session', duration(s.longestSession.durationMs));
  if (s.totals.linesAdded || s.totals.linesRemoved) row('Lines changed', `+${fmt(s.totals.linesAdded)} / -${fmt(s.totals.linesRemoved)}`);
  if (s.firstEver) row('First day ever', longDate(s.firstEver));
  if (s.projectsEver) row('Projects ever', fmt(s.projectsEver));
  if (s.words) row('Said please', `${fmt(s.words.please)} times`);
  if (s.totals.limitHits) {
    const { limitHits: n, limitHitsHour: hr = 0, limitHitsWeekly: wk = 0 } = s.totals;
    row('Usage limit hit', `${fmt(n)} time${n === 1 ? '' : 's'}${hr || wk ? ` (${fmt(hr)} five-hour, ${fmt(wk)} weekly)` : ''}`);
  }
  if (s.words?.absolutelyRight) row('Absolutely right', `${fmt(s.words.absolutelyRight)} time${s.words.absolutelyRight === 1 ? '' : 's'}`);
  if (s.apiCost?.usd >= 1) row('At API prices', `$${fmt(Math.round(s.apiCost.usd))} (${fmt(s.apiCost.days)} days with full detail)`);

  const list = (heading, items, value) => {
    if (!items.length) return;
    lines.push('', `  ${b(heading)}`);
    items.forEach((x, i) => lines.push(`  ${dim(`${i + 1}.`)} ${x.name.padEnd(24)} ${dim(value(x))}`));
  };
  list('Top tools', s.topTools, (x) => fmt(x.count));
  list('Top projects', s.topProjects, (x) => `${fmt(x.messages)} messages`);
  list('Top models', s.topModels, (x) => `${compact(x.tokens)} tokens`);

  const p = s.personality;
  lines.push('', `  You are ${accent(b(`${p.emoji} ${p.name}`))}`, `  ${dim(p.reason)}`, '');

  lines.push(`  ${dim(coverageNote(s.coverage))}`, '');
  return lines.join('\n');
}

export const fmt = (n) => Math.round(n).toLocaleString('en-US');

export function compact(n) {
  if (n >= 1e9) return `${trim(n / 1e9)}B`;
  if (n >= 1e6) return `${trim(n / 1e6)}M`;
  if (n >= 1e4) return `${trim(n / 1e3)}K`;
  return fmt(n);
}
const trim = (x) => (x >= 100 ? x.toFixed(0) : x.toFixed(1).replace(/\.0$/, ''));

export function duration(ms) {
  const mins = Math.round(ms / 60000);
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function hour12(h) {
  if (h === 0) return '12am';
  if (h === 12) return '12pm';
  return h < 12 ? `${h}am` : `${h - 12}pm`;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthName = (ym) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
export const longDate = (d) => `${MONTHS[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8, 10))}, ${d.slice(0, 4)}`;
const shortDate = (d) => `${MONTHS[Number(d.slice(5, 7)) - 1].slice(0, 3)} ${Number(d.slice(8, 10))}`;

/** "Your 2026 with Claude Code" for a whole calendar year, otherwise a generic title. */
export function titleFor(range) {
  const { since, until } = range;
  if (since && until && since.endsWith('-01-01') && until.endsWith('-12-31') && since.slice(0, 4) === until.slice(0, 4)) {
    return `Your ${since.slice(0, 4)} with Claude Code`;
  }
  return 'Your Claude Code Wrapped';
}

/** How much history the numbers are based on. */
export function coverageNote(c) {
  if (!c.daysWithData) return 'No activity found.';
  let note = `Based on ${fmt(c.daysWithData)} active day${c.daysWithData === 1 ? '' : 's'} (${shortDate(c.firstDate)} to ${shortDate(c.lastDate)}).`;
  if (c.detailedDays && c.detailedDays < c.daysWithData) {
    note += ` Tools, models and lines changed cover the ${fmt(c.detailedDays)} day${c.detailedDays === 1 ? '' : 's'} with full detail, from ${shortDate(c.detailedFrom)}.`;
  }
  return note;
}

export { shortDate };
