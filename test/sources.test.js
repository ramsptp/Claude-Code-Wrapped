import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { findDataDirs, listSessionFiles, claudeJsonCandidates, notFoundHint } from '../src/find.js';
import { readSessionFile, isTypedPrompt } from '../src/sources/sessions.js';
import { readStatsCache } from '../src/sources/stats-cache.js';
import { readHistory } from '../src/sources/history.js';
import { readClaudeJson } from '../src/sources/claude-json.js';
import { loadAll } from '../src/sources/index.js';

const HOME = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'home');
const DATA = path.join(HOME, '.claude');
const SESSION = path.join(DATA, 'projects', 'C--code-demo', 'sess-1.jsonl');

// ---------- find ----------

test('findDataDirs: finds ~/.claude and ~/.config/claude', () => {
  const { dirs, checked } = findDataDirs({ env: {}, home: HOME });
  assert.deepEqual(dirs, [DATA, path.join(HOME, '.config', 'claude')]);
  assert.equal(checked.length, 2);
});

test('findDataDirs: --dir and CLAUDE_CONFIG_DIR come first, duplicates removed', () => {
  const { dirs, checked } = findDataDirs({ dir: DATA, env: { CLAUDE_CONFIG_DIR: DATA }, home: HOME });
  assert.equal(dirs[0], DATA);
  assert.equal(checked.length, 2, 'same folder given three ways is only checked once');
});

test('findDataDirs: reports where it looked when nothing exists', () => {
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'ccw-'));
  const { dirs, checked } = findDataDirs({ env: { CLAUDE_CONFIG_DIR: path.join(empty, 'nope') }, home: empty });
  assert.deepEqual(dirs, []);
  assert.equal(checked.length, 3);
  assert.match(notFoundHint(checked), /--dir/);
});

test('listSessionFiles: lists .jsonl files per project', () => {
  assert.deepEqual(listSessionFiles(DATA), [SESSION]);
  assert.deepEqual(listSessionFiles(path.join(HOME, 'missing')), []);
});

test('claudeJsonCandidates: data folder first, then home', () => {
  assert.deepEqual(claudeJsonCandidates(DATA, HOME), [path.join(DATA, '.claude.json'), path.join(HOME, '.claude.json')]);
});

// ---------- session files ----------

test('readSessionFile: counts only prompts the person typed', async () => {
  const s = await readSessionFile(SESSION);
  // string prompt + text/image prompt; not the tool result, meta note or compact summary
  assert.equal(s.prompts.length, 2);
  assert.equal(s.prompts[0].sessionId, 'sess-1');
  assert.equal(s.prompts[0].project, 'C:\\code\\demo');
  assert.equal(s.prompts[1].ts, Date.parse('2026-12-01T23:30:00.000Z'));
});

test('readSessionFile: merges a reply split over several lines', async () => {
  const s = await readSessionFile(SESSION);
  assert.equal(s.replies.length, 2, 'msg_A (2 lines) + msg_B; msg_C has a bad timestamp');
  const a = s.replies[0];
  assert.equal(a.model, 'claude-opus-5-5');
  assert.deepEqual(a.usage, { input: 10, output: 40, cacheRead: 100, cacheWrite: 50 });
  assert.deepEqual(a.tools, ['Write']);
  assert.deepEqual(s.replies[1].tools, ['Bash', 'Bash']);
  assert.deepEqual(s.replies[1].usage, { input: 3, output: 20, cacheRead: 0, cacheWrite: 0 });
});

test('readSessionFile: keeps the latest cost-state and counts bad lines', async () => {
  const s = await readSessionFile(SESSION);
  assert.deepEqual(s.costs['sess-1'], { linesAdded: 120, linesRemoved: 7, durationMs: 900000, startTime: 1796119200000 });
  assert.equal(s.badLines, 1);
});

test('readSessionFile: keeps no prompt text', async () => {
  const s = await readSessionFile(SESSION);
  const json = JSON.stringify(s);
  assert.ok(!json.includes('todo app'));
  assert.ok(!json.includes('dark mode'));
});

test('isTypedPrompt: edge cases', () => {
  assert.equal(isTypedPrompt({ message: { content: '   ' } }), false);
  assert.equal(isTypedPrompt({ message: { content: [] } }), false);
  assert.equal(isTypedPrompt({ message: {} }), false);
  assert.equal(isTypedPrompt({}), false);
});

// ---------- stats cache ----------

test('readStatsCache: reads daily totals and drops bad entries', () => {
  const c = readStatsCache(DATA);
  assert.equal(c.lastComputedDate, '2026-05-20');
  assert.deepEqual(c.days, [
    { date: '2026-03-14', messages: 120, sessions: 1, toolCalls: 40 },
    { date: '2026-04-02', messages: 30, sessions: 2, toolCalls: 0 },
  ]);
  assert.deepEqual(c.dailyModelTokens, [{ date: '2026-03-14', tokensByModel: { 'claude-opus-4-7': 5000 } }]);
  assert.deepEqual(c.modelUsage['claude-opus-4-7'], { input: 100, output: 2000, cacheRead: 9000, cacheWrite: 700 });
  assert.deepEqual(c.hourCounts, { 9: 1, 22: 2 });
  assert.deepEqual(c.longestSession, { durationMs: 3600000, messages: 120, ts: '2026-03-14T09:00:00.000Z' });
  assert.equal(c.totalMessages, 150);
});

test('readStatsCache: null when missing', () => {
  assert.equal(readStatsCache(path.join(HOME, '.config', 'claude')), null);
});

// ---------- history ----------

test('readHistory: keeps time and project, drops prompt text', () => {
  const h = readHistory(DATA);
  assert.deepEqual(h, [
    { ts: 1771437669144, project: 'C:\\code\\demo', sessionId: 'old-1' },
    { ts: 1771576318817, project: 'C:\\code\\other', sessionId: null },
  ]);
  assert.ok(!JSON.stringify(h).includes('SECRET'));
});

test('readHistory: empty when missing', () => {
  assert.deepEqual(readHistory(path.join(HOME, 'missing')), []);
});

// ---------- ~/.claude.json ----------

test('readClaudeJson: reads only stats fields, never account details', () => {
  const j = readClaudeJson(claudeJsonCandidates(DATA, HOME));
  assert.equal(j.firstStartTime, '2026-02-18T17:46:23.242Z');
  assert.equal(j.numStartups, 27);
  assert.deepEqual(Object.keys(j.projects), ['C:\\code\\demo', 'C:\\code\\abandoned']);
  assert.deepEqual(j.projects['C:\\code\\demo'], {
    lastSessionId: 'sess-1',
    lastDurationMs: 900000,
    lastLinesAdded: 120,
    lastLinesRemoved: 7,
    lastTokens: { input: 13, output: 60, cacheRead: 100, cacheWrite: 50 },
  });
  assert.ok(!JSON.stringify(j).includes('SECRET'), 'no secret field may leak through');
});

test('readClaudeJson: null when no candidate exists', () => {
  assert.equal(readClaudeJson([path.join(HOME, 'missing.json')]), null);
});

// ---------- everything ----------

test('loadAll: reads every folder and source', async () => {
  const { folders } = await loadAll({ env: {}, home: HOME });
  assert.equal(folders.length, 2);
  const [main, other] = folders;
  assert.equal(main.sessions.length, 1);
  assert.ok(main.statsCache);
  assert.equal(main.history.length, 2);
  assert.equal(main.claudeJson.numStartups, 27);
  assert.equal(other.sessions[0].prompts.length, 1);
  assert.equal(other.statsCache, null);
});

// ---------- words and interruptions ----------

import { countWords } from '../src/words.js';

test('countWords: polite words, ignoring pasted code and tool tags', () => {
  assert.deepEqual(countWords('Please fix it, thanks! Sorry, pleased? ```please``` <ide_selection>sorry</ide_selection> thank you'),
    { please: 1, thanks: 2, sorry: 1, total: 8 });
  assert.deepEqual(countWords(''), { please: 0, thanks: 0, sorry: 0, total: 0 });
});

test('readSessionFile: counts words only when asked, and interruptions are not prompts', async () => {
  const file = path.join(DATA, 'projects', 'C--code-demo', 'sess-1.jsonl');
  const plain = await readSessionFile(file);
  assert.equal(plain.prompts.length, 2);
  assert.equal(plain.prompts[0].words, undefined);
  assert.equal(plain.interruptions.length, 1);
  const counted = await readSessionFile(file, { words: true });
  assert.equal(counted.prompts[0].words.please, 1);
  assert.equal(counted.prompts[0].words.thanks, 1);
  assert.equal(counted.prompts[0].words.sorry, 0);
  assert.ok(!JSON.stringify(counted).includes('SECRETWORDS'), 'prompt text is never kept');
});

test('readHistory: word counts without the text', () => {
  const h = readHistory(DATA, { words: true });
  assert.deepEqual(h[0].words, { please: 0, thanks: 0, sorry: 0, total: 3 });
  assert.ok(!JSON.stringify(h).includes('SECRET'));
});
