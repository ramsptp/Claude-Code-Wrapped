process.env.TZ = 'UTC';

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadAll } from '../src/sources/index.js';
import { mergeSources } from '../src/merge.js';
import { computeStats } from '../src/stats.js';
import { buildReport, buildView, safeJson, STYLES } from '../src/report.js';
import { main, defaultReportPath } from '../src/cli.js';

const HOME = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'home');
const stats = async (opts = {}) =>
  computeStats(mergeSources((await loadAll({ env: {}, home: HOME })).folders), { since: '2026-01-01', until: '2026-12-31', ...opts });
const NOW = new Date('2026-12-20T12:00:00Z');

test('view: formatted values for the page', async () => {
  const v = buildView(await stats(), NOW);
  assert.equal(v.title, 'Your 2026 with Claude Code');
  assert.equal(v.year, '2026');
  assert.equal(v.numbers.sessions, '7');
  assert.equal(v.numbers.tokens, '5,073');
  assert.equal(v.first.date, 'February 18, 2026');
  assert.equal(v.rhythm.favorite, '8am');
  assert.equal(v.rhythm.hours.length, 24);
  assert.equal(v.rhythm.weekend.weekdayPct + v.rhythm.weekend.weekendPct, 100);
  assert.deepEqual(v.tools.map((t) => [t.name, t.value, t.pct]), [['Bash', '2', 1], ['Write', '1', 0.5]]);
  assert.equal(v.streak.days, '2');
  assert.equal(v.generated, 'December 20, 2026');
  assert.equal(v.empty, false);
});

test('card: personality, six stats, never project names', async () => {
  const s = await stats();
  const card = buildView(s, NOW).card;
  assert.equal(card.title, 'My 2026 with Claude Code');
  assert.equal(card.kicker, 'Claude Code Wrapped 2026');
  assert.deepEqual(card.stats, [
    ['Tokens', '5,073'], ['Sessions', '7'], ['Days active', '6'],
    ['Longest streak', '2 days'], ['Favorite hour', '8am'], ['Top tool', 'Bash'],
  ]);
  assert.equal(card.filename, 'claude-code-wrapped-2026.png');
  assert.equal(card.url, 'github.com/ramsptp/Claude-Code-Wrapped');
  assert.ok(!JSON.stringify(card).includes('demo'), 'no project names on the card');
});

test('card: works without tools or a full year', async () => {
  const s = await stats({ since: '2026-02-01', until: '2026-02-28' });
  const card = buildView(s, NOW).card;
  assert.equal(card.title, 'My Claude Code Wrapped');
  assert.equal(card.filename, 'claude-code-wrapped-card.png');
  assert.ok(card.stats.length >= 3 && card.stats.length <= 6);
  assert.ok(!card.stats.some(([l]) => l === 'Top tool'));
});

test('view: empty range', async () => {
  const v = buildView(await stats({ since: '2025-01-01', until: '2025-12-31' }), NOW);
  assert.equal(v.empty, true);
  assert.equal(v.rhythm, null);
  assert.equal(v.tools, null);
});

test('report: one self-contained HTML file with the data inside', async () => {
  const html = buildReport(await stats(), { now: NOW });
  assert.match(html, /^<!DOCTYPE html>/);
  assert.ok(!html.includes('/*__VIEW__*/null'), 'placeholder replaced');
  assert.match(html, /"title":"Your 2026 with Claude Code"/);
  assert.ok(!/<(script|link|img)[^>]+(src|href)=["']?https?:/i.test(html), 'loads nothing from the internet');
  assert.match(html, /default-src 'none'/, 'content security policy blocks network requests');
});

test('report: folder names cannot break out of the script tag', async () => {
  const s = await stats();
  s.topProjects = [{ name: '</script><img src=x onerror=alert(1)>', messages: 5 }];
  const html = buildReport(s, { now: NOW });
  assert.ok(!html.includes('</script><img'));
  assert.equal(safeJson({ a: '<&> ' }), '{"a":"\\u003c\\u0026\\u003e\\u2028"}');
  assert.deepEqual(JSON.parse(safeJson({ a: '</script>' })), { a: '</script>' });
});

test('report: hidden project names stay hidden in the page', async () => {
  const html = buildReport(await stats({ hideProjects: true }), { now: NOW });
  assert.ok(!html.includes('"demo"'));
  assert.match(html, /Project A/);
});

test('defaultReportPath', () => {
  assert.equal(defaultReportPath({ since: '2026-01-01', until: '2026-12-31' }, '/h'), path.join('/h', '.claude-code-wrapped', 'wrapped-2026.html'));
  assert.equal(defaultReportPath({ since: '2026-03-01', until: '2026-12-31' }, '/h'), path.join('/h', '.claude-code-wrapped', 'wrapped-2026-03-01_to_2026-12-31.html'));
});

test('report: fonts are embedded and allowed by the security policy', async () => {
  const html = buildReport(await stats(), { now: NOW });
  assert.ok(!html.includes('/*__FONTS__*/'), 'fonts placeholder replaced');
  for (const family of ['Bricolage Grotesque', 'Newsreader', 'Space Grotesk', 'DM Mono']) {
    assert.match(html, new RegExp(`font-family: "${family}"; font-weight: [\\d ]+; font-style: normal; font-display: block; src: url\\(data:font/woff2;base64,`));
  }
  assert.match(html, /font-src data:/);
  assert.ok(!/url\(https?:/i.test(html), 'no fonts from the internet');
});

test('report: style choice', async () => {
  const s = await stats();
  assert.deepEqual(STYLES, ['zine', 'parchment', 'ember', 'telemetry']);
  assert.match(buildReport(s, { now: NOW }), /"style":null/);
  assert.match(buildReport(s, { now: NOW, style: 'ember' }), /"style":"ember"/);
  assert.throws(() => buildReport(s, { now: NOW, style: 'neon' }), /Unknown style "neon"/);
});

test('report: habits, the bill, commands and holidays', async () => {
  const s = await stats();
  assert.equal(s.words.absolutelyRight, 1);
  assert.deepEqual(s.topPrograms, [{ name: 'npm test', count: 1 }]);
  assert.ok(s.apiCost && s.apiCost.usd > 0 && s.apiCost.days >= 1);
  assert.ok(Array.isArray(s.holidays));
  assert.equal(s.activity['2026-12-01'] > 0, true);
  const v = buildView(s, NOW);
  assert.equal(v.habits.absolutelyRight, '1');
  assert.equal(v.programs.items[0].name, 'npm test');
  assert.equal(v.programs.quip, 'Tested more often than most people drink water.');
  assert.equal(v.bill, null, 'under $1 is not worth a slide');
  const html = buildReport(s, { now: NOW });
  for (const text of ['SECRETDIR', 'SECRETSCRIPT', 'SECRETTOKEN', 'SECRETREPLY']) assert.ok(!html.includes(text), `no command or reply text: ${text}`);
  const quiet = buildView(await stats({ words: false }), NOW);
  assert.equal(quiet.habits, null, '--no-words hides the habits slide');
});

test('view: the bill, and holidays spent with Claude', async () => {
  const s = await stats();
  const v = buildView({ ...s, apiCost: { usd: 1234.5, days: 1 }, holidays: [{ name: 'Christmas Day', date: '2026-12-25', messages: 40 }] }, NOW);
  assert.equal(v.bill.usd, '$1,235');
  assert.equal(v.bill.chai, '11,401', '₹10 a cup at ₹92.35 to the dollar');
  assert.equal(v.bill.chaiUsd, '$0.11');
  assert.equal(v.bill.rupees, '₹114,006');
  assert.equal(v.bill.chaiTime, '16 years', 'at two cups a day');
  assert.equal(v.bill.allDays, s.daysActive <= 1);
  assert.match(v.bill.url, /^https:\/\/platform\.claude\.com\//);
  assert.equal(buildView({ ...s, apiCost: { usd: 12.345, days: 1 } }, NOW).bill.usd, '$12.35');
  assert.deepEqual(v.holidays, [{ name: 'Christmas Day', date: 'December 25, 2026', messages: '40' }]);
});

test('report: the card footer can be turned off', async () => {
  const html = buildReport(await stats(), { now: NOW });
  assert.match(html, /type: "checkbox", checked: true/, 'footer checkbox, on by default');
  assert.match(html, /if \(!showFooter\) return;/, 'footer skipped when off');
});

test('report: every personality has a badge', async () => {
  const html = buildReport(await stats(), { now: NOW });
  for (const id of ['night-shift', 'bash-goblin', 'weekend-warrior', 'marathoner', 'refactorer', 'explorer', 'builder', 'early-bird', 'collaborator']) {
    assert.ok(html.includes(`"${id}": '<`), `badge for ${id}`);
  }
});

test('report: new totals, and prompt text never reaches the page', async () => {
  const s = await stats();
  assert.ok(s.totals.activeMs > 0, 'time spent is counted');
  assert.equal(s.totals.interruptions, 1);
  assert.equal(s.words.please, 1);
  assert.ok(s.projectsInRange >= 1);
  const v = buildView(s, NOW);
  assert.ok(v.glance && v.glance.sessions);
  assert.equal(v.manners.please, '1');
  assert.ok(v.footprint && v.footprint.water.length === 2 && v.footprint.sources.length === 3);
  const html = buildReport(s, { now: NOW });
  for (const text of ['SECRETWORDS', 'todo app', 'dark mode', 'SECRET PROMPT']) assert.ok(!html.includes(text), `no prompt text: ${text}`);
});

test('stats: words can be turned off', async () => {
  const s = await stats({ words: false });
  assert.equal(s.words, null);
  assert.equal(buildView(s, NOW).manners.please, null, 'interruptions still shown');
});

test('view: "where it started" says when it was before this year', async () => {
  const s = await stats();
  const v = buildView({ ...s, firstEver: '2025-03-14' }, NOW);
  assert.equal(v.first.before, true);
  assert.equal(v.first.monthYear, 'March 2025');
  assert.equal(v.first.togetherText, 'This is your second year together.');
  assert.equal(buildView({ ...s, firstEver: '2026-02-18' }, NOW).first.before, false);
});

test('cli: rejects an unknown style', async () => {
  const errors = [];
  const err = console.error;
  console.error = (x) => errors.push(String(x));
  try {
    assert.equal(await main(['--style', 'neon', '--no-archive', '--no-open']), 1);
    assert.match(errors.join('\n'), /Unknown style "neon"/);
  } finally {
    console.error = err;
  }
});

test('cli: saves the report without opening it', async () => {
  const saved = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE, CLAUDE_CONFIG_DIR: process.env.CLAUDE_CONFIG_DIR };
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ccw-')), 'report.html');
  const logs = [];
  const log = console.log;
  process.env.HOME = HOME;
  process.env.USERPROFILE = HOME;
  delete process.env.CLAUDE_CONFIG_DIR;
  console.log = (x) => logs.push(String(x));
  try {
    assert.equal(await main(['--year', '2026', '--no-archive', '--no-open', '--out', out]), 0);
    assert.ok(fs.readFileSync(out, 'utf8').startsWith('<!DOCTYPE html>'));
    assert.match(logs.join('\n'), /Your report is saved/);
  } finally {
    console.log = log;
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test('limits: own slide only when the limit was hit, even without word counts', async () => {
  const s = await stats();
  assert.equal(buildView(s, NOW).limits, null, 'no hits, no slide');
  const hit = { ...s, words: null, totals: { ...s.totals, limitHits: 4 }, limitWorstDay: { date: '2026-03-01', hits: 2 } };
  const v = buildView(hit, NOW);
  assert.equal(v.limits.hits, '4');
  assert.equal(v.limits.worstDay.hits, '2');
  assert.equal(v.limits.hour, null, 'no split when the notes never said which limit');
  const split = buildView({ ...hit, totals: { ...hit.totals, limitHitsHour: 3, limitHitsWeekly: 1 } }, NOW).limits;
  assert.equal(split.hour, '3');
  assert.equal(split.weekly, '1');
  assert.match(v.limits.worstDay.date, /March 1, 2026/);
  assert.equal(buildView({ ...hit, totals: { ...hit.totals, limitHits: 1 }, limitWorstDay: { date: '2026-03-01', hits: 1 } }, NOW).limits.worstDay, null, 'one hit has no worst day');
});
