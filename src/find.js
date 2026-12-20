import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Work out which Claude Code data folders to read.
 *
 * Order: --dir, CLAUDE_CONFIG_DIR, ~/.claude, ~/.config/claude.
 * Every candidate that exists is returned (deduplicated), so people with
 * more than one folder get all of their history.
 *
 * @param {object} [opts]
 * @param {string} [opts.dir]   explicit folder from --dir
 * @param {object} [opts.env]   environment variables (defaults to process.env)
 * @param {string} [opts.home]  home folder (defaults to os.homedir())
 * @returns {{ dirs: string[], checked: string[] }}
 */
export function findDataDirs({ dir, env = process.env, home = os.homedir() } = {}) {
  const candidates = [];
  if (dir) candidates.push(dir);
  if (env.CLAUDE_CONFIG_DIR) candidates.push(env.CLAUDE_CONFIG_DIR);
  candidates.push(path.join(home, '.claude'));
  candidates.push(path.join(home, '.config', 'claude'));

  const checked = [];
  const dirs = [];
  const seen = new Set();
  for (const c of candidates) {
    const abs = path.resolve(c);
    const key = process.platform === 'win32' ? abs.toLowerCase() : abs;
    if (seen.has(key)) continue;
    seen.add(key);
    checked.push(abs);
    if (isDir(abs)) dirs.push(abs);
  }
  return { dirs, checked };
}

/**
 * List every session file: <dataDir>/projects/<project>/<session>.jsonl
 * @param {string} dataDir
 * @returns {string[]}
 */
export function listSessionFiles(dataDir) {
  const projectsDir = path.join(dataDir, 'projects');
  if (!isDir(projectsDir)) return [];
  const files = [];
  for (const project of safeReaddir(projectsDir)) {
    const projectDir = path.join(projectsDir, project);
    if (!isDir(projectDir)) continue;
    for (const f of safeReaddir(projectDir)) {
      if (f.endsWith('.jsonl')) files.push(path.join(projectDir, f));
    }
  }
  return files;
}

/**
 * Where ~/.claude.json might be for a given data folder. With
 * CLAUDE_CONFIG_DIR it lives inside that folder; normally it is in home.
 */
export function claudeJsonCandidates(dataDir, home = os.homedir()) {
  return [path.join(dataDir, '.claude.json'), path.join(home, '.claude.json')];
}

/** Hint shown when no data folder is found. */
export function notFoundHint(checked) {
  const lines = ['No Claude Code data folder found. Looked in:', ...checked.map((c) => `  - ${c}`)];
  lines.push('', 'Point to it with --dir <path>.');
  if (process.platform === 'win32') {
    lines.push('If you use Claude Code inside WSL, try: --dir \\\\wsl$\\Ubuntu\\home\\<user>\\.claude');
  }
  return lines.join('\n');
}

function isDir(p) {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

function safeReaddir(p) {
  try {
    return fs.readdirSync(p);
  } catch {
    return [];
  }
}
