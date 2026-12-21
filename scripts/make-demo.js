#!/usr/bin/env node
/**
 * Build a demo report from made-up data, and screenshot it for the README.
 *
 *   node scripts/make-demo.js            writes docs/demo/report.html
 *   node scripts/make-demo.js --shots    also writes docs/images/*.png (needs Chrome or Edge)
 *
 * Nothing here reads real Claude Code history.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mergeSources } from '../src/merge.js';
import { computeStats } from '../src/stats.js';
import { buildReport } from '../src/report.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_HTML = path.join(ROOT, 'docs', 'demo', 'report.html');
const OUT_IMAGES = path.join(ROOT, 'docs', 'images');

// Deterministic randomness so the demo is the same every run.
let seed = 20261220;
const rand = () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const int = (a, b) => a + Math.floor(rand() * (b - a + 1));
// A third stream for usage-limit hits, so adding them didn't change the other demo numbers.
let seed3 = 4242;
const rand3 = () => {
  seed3 |= 0; seed3 = (seed3 + 0x6d2b79f5) | 0;
  let t = Math.imul(seed3 ^ (seed3 >>> 15), 1 | seed3);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
// A second stream for the habits fields, so adding them didn't change the other demo numbers.
let seed2 = 1225;
const rand2 = () => {
  seed2 |= 0; seed2 = (seed2 + 0x6d2b79f5) | 0;
  let t = Math.imul(seed2 ^ (seed2 >>> 15), 1 | seed2);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const PROGRAMS = { 'npm test': 30, 'git status': 22, 'git diff': 14, node: 10, ls: 8, 'git commit': 6, 'npm run': 5 };
const pick2 = (weights) => {
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  let r = rand2() * total;
  for (const [k, w] of Object.entries(weights)) if ((r -= w) <= 0) return k;
  return Object.keys(weights)[0];
};
const pick = (weights) => {
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  let r = rand() * total;
  for (const [k, w] of Object.entries(weights)) if ((r -= w) <= 0) return k;
  return Object.keys(weights)[0];
};

const PROJECTS = {
  '/Users/demo/code/pixel-forge': 34,
  '/Users/demo/code/api-gateway': 22,
  '/Users/demo/code/portfolio': 14,
  '/Users/demo/code/rust-raytracer': 12,
  '/Users/demo/code/ml-notebooks': 9,
  '/Users/demo/dotfiles': 5,
};
const HOURS = { 9: 5, 10: 9, 11: 10, 12: 4, 13: 5, 14: 8, 15: 9, 16: 8, 17: 5, 18: 3, 19: 4, 20: 6, 21: 9, 22: 12, 23: 6, 0: 2 };
const TOOLS = { Edit: 34, Read: 22, Bash: 15, Grep: 9, Write: 7, Glob: 5, TodoWrite: 4, WebSearch: 3, WebFetch: 1 };
const local = (y, m, d, h, min = 0, s = 0) => new Date(y, m - 1, d, h, min, s).getTime();
const isoDate = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

// January to early November: daily totals, as the /stats cache keeps them.
const statsDays = [];
const dailyModelTokens = [];
const history = [];
for (let m = 1; m <= 11; m++) {
  const last = m === 11 ? 10 : new Date(2026, m, 0).getDate();
  for (let d = 1; d <= last; d++) {
    const dow = new Date(2026, m - 1, d).getDay();
    if (rand() > (dow === 0 || dow === 6 ? 0.25 : 0.6) + m * 0.015) continue;
    const messages = int(60, 700);
    statsDays.push({ date: isoDate(2026, m, d), messages, sessions: int(1, 3), toolCalls: Math.round(messages * 0.45) });
    const model = m < 4 ? 'claude-sonnet-4-6' : m < 8 ? 'claude-opus-4-7' : 'claude-opus-5';
    dailyModelTokens.push({ date: isoDate(2026, m, d), tokensByModel: { [model]: messages * int(450, 900) } });
    for (let i = int(3, 14); i > 0; i--) {
      history.push({ ts: local(2026, m, d, Number(pick(HOURS)), int(0, 59)), project: pick(PROJECTS), sessionId: `h-${m}-${d}-${i % 2}` });
    }
  }
}

// Mid-November to December 20: full detail, as session files have it.
const sessionFiles = [];
let sid = 0;
for (let day = 0; day < 30; day++) {
  const date = new Date(2026, 10, 21 + day);
  if (rand() < 0.22) continue;
  for (let n = int(1, 2); n > 0; n--) {
    const id = `demo-${++sid}`;
    const project = pick(PROJECTS);
    let t = local(date.getFullYear(), date.getMonth() + 1, date.getDate(), Number(pick(HOURS)), int(0, 40));
    const prompts = [];
    const replies = [];
    for (let p = int(6, 22); p > 0; p--) {
      const total = int(4, 60);
      prompts.push({ ts: t, sessionId: id, project, words: { please: rand() < 0.3 ? 1 : 0, thanks: rand() < 0.12 ? 1 : 0, sorry: rand() < 0.02 ? 1 : 0, total,
        goOn: rand2() < 0.14 ? 1 : 0, stillBroken: rand2() < 0.05 ? 1 : 0, yells: rand2() < 0.01 ? 1 : 0, swears: rand2() < 0.02 ? 1 : 0 } });
      for (let r = int(2, 7); r > 0; r--) {
        t += int(8, 70) * 1000;
        const tools = [];
        for (let k = int(0, 2); k > 0; k--) tools.push(pick(TOOLS));
        replies.push({
          ts: t, sessionId: id, project, sidechain: false,
          model: rand() < 0.82 ? 'claude-opus-5-5' : 'claude-sonnet-5-5',
          usage: { input: int(2, 60), output: int(150, 2400), cacheRead: int(20000, 140000), cacheWrite: int(0, 9000) },
          tools,
          programs: tools.filter((x) => x === 'Bash').map(() => pick2(PROGRAMS)),
          words: { claudeWords: Math.round(rand2() * 160) + 20, absolutelyRight: rand2() < 0.022 ? 1 : 0 },
        });
      }
      t += int(1, 9) * 60000;
    }
    const interruptions = replies.filter(() => rand() < 0.012).map((r) => ({ ts: r.ts + 1000, sessionId: id }));
    // Now and then a long session runs into the usage limit (sometimes twice, hours apart).
    const limitHits = replies.length > 30 && rand3() < 0.4
      ? [{ ts: replies[replies.length - 1].ts + 60000, sessionId: id, kind: rand3() < 0.15 ? 'weekly' : 'hour' }, ...(rand3() < 0.3 ? [{ ts: replies[replies.length - 1].ts + 3 * 3600000, sessionId: id, kind: 'hour' }] : [])]
      : [];
    sessionFiles.push({ file: `${id}.jsonl`, prompts, replies, interruptions, limitHits, badLines: 0,
      costs: { [id]: { linesAdded: int(40, 900), linesRemoved: int(10, 300), durationMs: t - prompts[0].ts, startTime: prompts[0].ts } } });
  }
}

const folders = [{
  dir: '/Users/demo/.claude',
  sessions: sessionFiles,
  statsCache: { lastComputedDate: '2026-11-10', firstSessionDate: '2026-01-05T09:12:00.000Z', days: statsDays, dailyModelTokens, modelUsage: {}, hourCounts: {}, longestSession: null, totalSessions: 0, totalMessages: 0 },
  history,
  claudeJson: { file: 'demo', firstStartTime: '2025-03-14T09:12:00.000Z', numStartups: 214, projects: Object.fromEntries(Object.keys(PROJECTS).map((p) => [p, {}])) },
}];

const stats = computeStats(mergeSources(folders), { since: '2026-01-01', until: '2026-12-31', today: '2026-12-20' });
fs.mkdirSync(path.dirname(OUT_HTML), { recursive: true });
fs.writeFileSync(OUT_HTML, buildReport(stats, { now: new Date(2026, 11, 20) }));
console.log(`Demo report: ${path.relative(ROOT, OUT_HTML)}  (${stats.personality.emoji} ${stats.personality.name}, ${stats.daysActive} days)`);

if (process.argv.includes('--shots')) {
  const browser = findBrowser();
  if (!browser) {
    console.error('No Chrome or Edge found; skipping screenshots.');
    process.exit(1);
  }
  fs.mkdirSync(OUT_IMAGES, { recursive: true });
  const url = pathToFileURL(OUT_HTML).href;
  const shots = [
    ['card.png', '#card&style=zine', '1080,1350'],
    ...['zine', 'parchment', 'ember', 'telemetry'].map((st) => [`card-${st}.png`, `#card&style=${st}`, '1080,1350']),
    ['slide-intro.png', '#shot=0&style=zine', '1440,900'],
    ['slide-glance.png', '#shot=2&style=zine', '1440,900'],
    ['slide-numbers.png', '#shot=3&style=zine', '1440,900'],
    ['slide-rhythm.png', '#shot=4&style=zine', '1440,900'],
    ['slide-tools.png', '#shot=6&style=zine', '1440,900'],
    ['slide-manners.png', '#shot=9&style=zine', '1440,900'],
    ['slide-habits.png', '#shot=10&style=zine', '1440,900'],
    ['slide-limits.png', '#shot=11&style=zine', '1440,900'],
    ['slide-footprint.png', '#shot=12&style=zine', '1440,900'],
    ['slide-bill.png', '#shot=13&style=zine', '1440,900'],
    ['slide-personality.png', '#shot=14&style=zine', '1440,900'],
  ];
  for (const [file, hash, size] of shots) {
    const out = path.join(OUT_IMAGES, file);
    const r = spawnSync(browser, [
      '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
      `--window-size=${size}`, '--virtual-time-budget=3000', `--screenshot=${out}`, url + hash,
    ], { stdio: 'ignore', timeout: 60000 });
    console.log(`${r.status === 0 && fs.existsSync(out) ? 'wrote' : 'FAILED'} ${path.relative(ROOT, out)}`);
  }
}

function findBrowser() {
  const candidates = process.platform === 'win32'
    ? ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe']
    : process.platform === 'darwin'
      ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge']
      : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
  return candidates.find((c) => fs.existsSync(c)) ?? null;
}
