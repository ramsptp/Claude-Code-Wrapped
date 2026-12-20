// Fixed time zone so local dates and hours are the same on every machine.
process.env.TZ = 'UTC';

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadAll } from '../src/sources/index.js';
import { mergeSources, emptyDay, dayKey, activeTime, makeProjectResolver, displayPath } from '../src/merge.js';
import { readArchive, writeArchive } from '../src/archive.js';
import { computeStats, longestStreak, displayToolName, displayModelName, hourLabel, folderName } from '../src/stats.js';
import { pickPersonality } from '../src/personality.js';
import { formatSummary, compact, duration, hour12 } from '../src/summary.js';
import { main, resolveRange } from '../src/cli.js';

const HOME = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'home');
const load = async () => (await loadAll({ env: {}, home: HOME })).folders;
const tmpFile = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ccw-')), 'archive.json');

test('time zone is fixed for these tests', () => {
  assert.equal(dayKey(Date.parse('2026-12-01T23:30:00Z')), '2026-12-01');
});

// ---------- merge ----------

test('merge: session days have full detail', async () => {
  const m = mergeSources(await load());
  const d = m.days['2026-12-01'];
  assert.equal(d.source, 'sessions');
  assert.equal(d.prompts, 2);
  assert.equal(d.messages, 4, '2 prompts + 2 replies');
  assert.equal(d.tokens, 73, 'input + output only');
  assert.equal(d.cacheRead, 100);
  assert.deepEqual(d.tools, { Write: 1, Bash: 2 });
  assert.deepEqual(d.tokensByModel, { 'claude-opus-5-5': 73 });
  assert.equal(d.linesAdded, 120);
  assert.equal(d.sessions, 1);
  assert.equal(d.hours[10], 1);
  assert.equal(d.hours[23], 1);
  assert.equal(m.days['2026-12-02'].prompts, 1, 'second data folder is read too');
});

test('merge: /stats cache and history fill older days', async () => {
  const m = mergeSources(await load());
  assert.equal(m.days['2026-03-14'].source, 'stats-cache');
  assert.equal(m.days['2026-03-14'].tokens, 5000);
  assert.equal(m.days['2026-03-14'].messages, 120);
  assert.equal(m.days['2026-02-18'].source, 'history');
  assert.equal(m.days['2026-02-18'].prompts, 1);
  assert.equal(m.days['2026-02-18'].hours[18], 1);
  assert.deepEqual(Object.keys(m.days), ['2026-02-18', '2026-02-20', '2026-03-14', '2026-04-02', '2026-12-01', '2026-12-02']);
});

test('merge: ~/.claude.json is counted once even when two folders share it', async () => {
  const m = mergeSources(await load());
  assert.equal(m.meta.numStartups, 27);
  assert.equal(m.meta.firstStartTime, '2026-02-18T17:46:23.242Z');
  assert.deepEqual(m.meta.projectsEver.sort(), ['C:/code/abandoned', 'C:/code/demo', 'C:/code/other']);
});

test('merge: history adds hours to /stats cache days but never doubles their counts', () => {
  const ts = Date.parse('2026-03-14T21:15:00Z');
  const folder = {
    dir: 'x', sessions: [], claudeJson: null,
    statsCache: { lastComputedDate: '2026-03-14', days: [{ date: '2026-03-14', messages: 50, sessions: 1, toolCalls: 3 }], dailyModelTokens: [], longestSession: null },
    history: [{ ts, project: 'p', sessionId: 's' }],
  };
  const d = mergeSources([folder]).days['2026-03-14'];
  assert.equal(d.source, 'stats-cache');
  assert.equal(d.messages, 50);
  assert.equal(d.prompts, 0);
  assert.equal(d.hours[21], 1);
});

test('merge: archive keeps days whose session files are gone; fuller data wins', async () => {
  const old = { ...emptyDay('2026-01-05', 'sessions'), messages: 9, prompts: 3 };
  const bigger = { ...emptyDay('2026-12-01', 'sessions'), messages: 99 };
  const m = mergeSources(await load(), { days: { '2026-01-05': old, '2026-12-01': bigger }, sessions: {} });
  assert.equal(m.days['2026-01-05'].messages, 9);
  assert.equal(m.days['2026-12-01'].messages, 99, 'archive saw more of that day');
  const smaller = { ...emptyDay('2026-12-01', 'sessions'), messages: 1 };
  assert.equal(mergeSources(await load(), { days: { '2026-12-01': smaller }, sessions: {} }).days['2026-12-01'].messages, 4);
});

test('activeTime: skips breaks longer than 30 minutes', () => {
  const m = 60e3;
  assert.equal(activeTime([]), 0);
  assert.equal(activeTime([0, 10 * m, 20 * m]), 20 * m);
  assert.equal(activeTime([20 * m, 0, 10 * m, 5 * 24 * 60 * m, 5 * 24 * 60 * m + m]), 21 * m, 'resumed days later');
});

test('merge: longest session uses active time, not first-to-last message', async () => {
  const m = mergeSources(await load());
  assert.equal(m.sessions['sess-1'].activeMs, 60e3, '10:00 to 10:01, then a long break before 23:30');
});

test('project resolver: rolls subfolders up, ignores case and slashes, skips scratch', () => {
  const folders = [{
    dir: 'x', statsCache: null, history: [{ ts: 1, project: 'C:\\code\\game', sessionId: 'h' }],
    claudeJson: { file: 'f', projects: { 'c:/code/app': {}, 'C:/Users/me': {} } },
    sessions: [{ prompts: [{ ts: 5, sessionId: 's', project: 'D:\\work\\site' }, { ts: 9, sessionId: 's', project: 'D:\\work\\site\\src' }], replies: [], costs: {} }],
  }];
  const r = makeProjectResolver(folders);
  assert.equal(r('C:\\code\\app\\src\\deep'), 'C:/code/app');
  assert.equal(r('C:\\CODE\\APP'), 'C:/code/app');
  assert.equal(r('C:\\code\\game\\Assets\\Scripts'), 'C:/code/game');
  assert.equal(r('C:\\code\\gamer'), 'C:/code/gamer', 'prefix must end at a folder boundary');
  assert.equal(r('D:\\work\\site\\src'), 'D:/work/site', 'where a session began is a main folder');
  assert.equal(r('C:\\Users\\me\\Downloads'), 'C:/Users/me');
  assert.equal(r('C:\\Users\\me\\AppData\\Roaming\\Claude\\scratch-workspaces\\a\\b'), null);
  assert.equal(r(null), null);
  assert.equal(displayPath('/home/me/code/'), '/home/me/code');
});

// ---------- archive ----------

test('archive: round trip keeps only detailed days', async () => {
  const file = tmpFile();
  const m = mergeSources(await load());
  const saved = writeArchive(file, m, new Date('2026-12-20T00:00:00Z'));
  assert.deepEqual(saved, { days: 2, sessions: 2 });
  const a = readArchive(file);
  assert.equal(a.updatedAt, '2026-12-20T00:00:00.000Z');
  assert.deepEqual(Object.keys(a.days), ['2026-12-01', '2026-12-02']);
  assert.deepEqual(a.days['2026-12-01'], m.days['2026-12-01']);
  assert.ok(!JSON.stringify(a).includes('todo app'), 'no prompt text');
});

test('archive: missing or broken file reads as empty', () => {
  const file = tmpFile();
  assert.deepEqual(readArchive(file).days, {});
  fs.writeFileSync(file, '{not json');
  assert.deepEqual(readArchive(file).days, {});
  fs.writeFileSync(file, JSON.stringify({ version: 999, days: { x: {} } }));
  assert.deepEqual(readArchive(file).days, {});
});

// ---------- stats ----------

test('stats: totals across all sources', async () => {
  const s = computeStats(mergeSources(await load()), { since: '2026-01-01', until: '2026-12-31' });
  assert.equal(s.daysActive, 6);
  assert.equal(s.totals.prompts, 5);
  assert.equal(s.totals.tokens, 5073);
  assert.equal(s.totals.sessions, 7, '2 detailed + 3 from /stats cache + 2 from history');
  assert.deepEqual(s.longestStreak, { days: 2, start: '2026-12-01', end: '2026-12-02' });
  assert.deepEqual(s.busiestDay, { date: '2026-03-14', messages: 120 });
  assert.deepEqual(s.busiestMonth, { month: '2026-03', messages: 120 });
  assert.equal(s.favoriteHour, 8);
  assert.equal(s.hourLabel, 'Morning Person');
  assert.deepEqual(s.topTools, [{ name: 'Bash', count: 2 }, { name: 'Write', count: 1 }]);
  assert.deepEqual(s.topModels[0], { name: 'Opus 4.7', tokens: 5000 });
  assert.equal(s.topProjects[0].name, 'demo');
  assert.equal(s.firstEver, '2026-02-18');
  assert.equal(s.projectsEver, 3);
  assert.equal(s.longestSession.project, 'demo');
  assert.equal(s.coverage.detailedDays, 2);
  assert.deepEqual(s.coverage.sources, { sessions: 2, 'stats-cache': 2, history: 2 });
});

test('stats: date range and hidden project names', async () => {
  const s = computeStats(mergeSources(await load()), { since: '2026-12-01', until: '2026-12-31', hideProjects: true });
  assert.equal(s.daysActive, 2);
  assert.equal(s.totals.sessions, 2);
  assert.deepEqual(s.topProjects.map((p) => p.name), ['Project A', 'Project B']);
  assert.equal(s.longestSession.project, 'Project A');
  assert.ok(!JSON.stringify(s).includes('demo'));
});

test('stats: empty range', async () => {
  const s = computeStats(mergeSources(await load()), { since: '2025-01-01', until: '2025-12-31' });
  assert.equal(s.daysActive, 0);
  assert.equal(s.favoriteHour, null);
  assert.match(formatSummary(s), /No Claude Code activity/);
});

test('longestStreak', () => {
  assert.equal(longestStreak([]), null);
  assert.deepEqual(longestStreak(['2026-02-27', '2026-02-28', '2026-03-01', '2026-03-05']), { days: 3, start: '2026-02-27', end: '2026-03-01' });
  assert.deepEqual(longestStreak(['2026-12-31', '2027-01-01']), { days: 2, start: '2026-12-31', end: '2027-01-01' });
});

test('display names', () => {
  assert.equal(displayToolName('Bash'), 'Bash');
  assert.equal(displayToolName('mcp__ccd_turn__update_plan'), null);
  assert.equal(displayToolName('mcp__unityMCP__manage_scene'), 'unityMCP (MCP)');
  assert.equal(displayToolName('mcp__Claude_Browser__navigate'), 'Browser');
  assert.equal(displayModelName('claude-opus-5-5'), 'Opus 5.5');
  assert.equal(displayModelName('claude-haiku-4-5-20251001'), 'Haiku 4.5');
  assert.equal(displayModelName('claude-opus-4-20250514'), 'Opus 4');
  assert.equal(displayModelName('claude-3-5-sonnet-20241022'), 'Sonnet 3.5');
  assert.equal(displayModelName('<synthetic>'), null);
  assert.equal(folderName('C:\\Users\\me\\code\\demo'), 'demo');
  assert.equal(folderName('/home/me/code/demo/'), 'demo');
  assert.equal(folderName('C:/a/WBaB/Boat', 2), 'WBaB/Boat');
  assert.equal(hourLabel(2), 'Night Owl');
  assert.equal(hourLabel(6), 'Early Bird');
  assert.equal(hourLabel(14), 'Afternoon Coder');
  assert.equal(hourLabel(19), 'Evening Builder');
});

// ---------- personality ----------

const base = (over = {}) => ({
  nightShare: 0, favoriteHour: 14, longestSession: null,
  totals: { messages: 500, toolCalls: 0 }, weekend: { weekendShare: 0.2 },
  topTools: [], toolCounts: {}, ...over,
});
const withTools = (counts) => ({
  toolCounts: counts,
  topTools: Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count })),
});

test('personality: each rule', () => {
  assert.equal(pickPersonality(base({ nightShare: 0.5 })).id, 'night-shift');
  assert.equal(pickPersonality(base(withTools({ Bash: 80, Edit: 20 }))).id, 'bash-goblin');
  assert.equal(pickPersonality(base({ weekend: { weekendShare: 0.6 } })).id, 'weekend-warrior');
  assert.equal(pickPersonality(base({ longestSession: { durationMs: 7 * 3600e3 } })).id, 'marathoner');
  assert.equal(pickPersonality(base(withTools({ Edit: 60, Write: 10, Bash: 20 }))).id, 'refactorer');
  assert.equal(pickPersonality(base(withTools({ Read: 60, Grep: 20, Edit: 10, Write: 5 }))).id, 'explorer');
  assert.equal(pickPersonality(base(withTools({ Write: 40, Edit: 30, Bash: 20 }))).id, 'builder');
  assert.equal(pickPersonality(base({ favoriteHour: 6 })).id, 'early-bird');
  assert.equal(pickPersonality(base()).id, 'collaborator');
});

test('personality: tool rules need enough data', () => {
  assert.equal(pickPersonality(base(withTools({ Bash: 10 }))).id, 'collaborator');
});

test('personality: reason is a sentence', () => {
  const p = pickPersonality(base(withTools({ Bash: 80, Edit: 20 })));
  assert.equal(p.reason, "80% of Claude's tool calls were Bash commands.");
});

// ---------- summary + CLI ----------

test('summary formatting helpers', () => {
  assert.equal(compact(950), '950');
  assert.equal(compact(12_300), '12.3K');
  assert.equal(compact(2_965_287), '3M');
  assert.equal(compact(1_250_000), '1.3M');
  assert.equal(duration(45 * 60e3), '45 min');
  assert.equal(duration(135 * 60e3), '2h 15m');
  assert.equal(hour12(0), '12am');
  assert.equal(hour12(13), '1pm');
});

test('summary: shows the key stats and personality', async () => {
  const s = computeStats(mergeSources(await load()), { since: '2026-01-01', until: '2026-12-31' });
  const text = formatSummary(s);
  assert.match(text, /Your 2026 with Claude Code/);
  assert.match(text, /Sessions\s+7/);
  assert.match(text, new RegExp(s.personality.name));
  assert.match(text, /Based on 6 active days/);
});

test('resolveRange', () => {
  const now = new Date('2026-06-01T00:00:00Z');
  assert.deepEqual(resolveRange({}, now), { since: '2026-01-01', until: '2026-12-31' });
  assert.deepEqual(resolveRange({ year: '2025' }, now), { since: '2025-01-01', until: '2025-12-31' });
  assert.deepEqual(resolveRange({ since: '2026-03-01' }, now), { since: '2026-03-01', until: '2026-12-31' });
  assert.match(resolveRange({ year: '26' }, now).error, /--year/);
  assert.match(resolveRange({ since: '2026-13-45' }, now).error, /--since/);
  assert.match(resolveRange({ since: '2026-05-01', until: '2026-04-01' }, now).error, /after/);
});

test('cli: --json on fixture data, and save writes the archive', async () => {
  const saved = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE, CLAUDE_CONFIG_DIR: process.env.CLAUDE_CONFIG_DIR };
  const out = [];
  const log = console.log;
  process.env.HOME = HOME;
  process.env.USERPROFILE = HOME;
  delete process.env.CLAUDE_CONFIG_DIR;
  console.log = (x) => out.push(String(x));
  try {
    assert.equal(await main(['--year', '2026', '--json', '--no-archive']), 0);
    const stats = JSON.parse(out.join('\n'));
    assert.equal(stats.daysActive, 6);

    const file = tmpFile();
    out.length = 0;
    assert.equal(await main(['save', '--archive', file]), 0);
    assert.match(out[0], /Saved 2 detailed days and 2 sessions/);
    assert.ok(fs.existsSync(file));
  } finally {
    console.log = log;
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});
