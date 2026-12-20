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
import { buildReport, buildView, safeJson } from '../src/report.js';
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
