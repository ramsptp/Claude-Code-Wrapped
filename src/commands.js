/**
 * Which well-known programs Claude ran through its Bash tool ("git",
 * "npm test", "python"…).
 *
 * Only names on the lists below are kept, so a private script, folder or
 * argument can never show up: everything else in the command is dropped.
 */

const PROGRAMS = new Set([
  'git', 'gh', 'npm', 'npx', 'pnpm', 'yarn', 'bun', 'bunx', 'deno', 'node', 'tsc', 'tsx', 'vite', 'next', 'jest', 'vitest', 'eslint', 'prettier',
  'python', 'python3', 'py', 'pip', 'pip3', 'uv', 'poetry', 'pytest', 'ruff', 'mypy', 'black',
  'cargo', 'rustc', 'go', 'java', 'javac', 'mvn', 'gradle', 'dotnet', 'ruby', 'bundle', 'rails', 'php', 'composer', 'swift', 'xcodebuild', 'flutter', 'dart',
  'make', 'cmake', 'gcc', 'clang', 'docker', 'kubectl', 'terraform', 'aws', 'gcloud', 'az', 'vercel', 'firebase', 'supabase',
  'ls', 'cd', 'cat', 'head', 'tail', 'grep', 'rg', 'find', 'sed', 'awk', 'echo', 'mkdir', 'rm', 'cp', 'mv', 'touch', 'chmod', 'pwd', 'wc', 'sort', 'diff',
  'curl', 'wget', 'ssh', 'scp', 'tar', 'unzip', 'zip', 'jq', 'which', 'where', 'ps', 'kill', 'sleep', 'tree', 'du', 'df', 'open', 'start',
  'powershell', 'pwsh', 'bash', 'sh', 'zsh', 'cmd', 'sqlite3', 'psql', 'mysql', 'redis-cli', 'ffmpeg', 'claude',
]);

// For these, the next word is kept too when it's a common subcommand.
const SUBCOMMANDS = {
  git: ['status', 'diff', 'log', 'add', 'commit', 'push', 'pull', 'fetch', 'checkout', 'switch', 'branch', 'merge', 'rebase', 'stash', 'reset', 'show', 'clone', 'init', 'restore', 'tag', 'remote', 'rm', 'mv', 'blame', 'cherry-pick'],
  npm: ['test', 'run', 'install', 'i', 'ci', 'start', 'publish', 'view', 'pack', 'init', 'update', 'uninstall', 'audit', 'version', 'ls', 'exec', 'whoami', 'login'],
  pnpm: ['test', 'run', 'install', 'i', 'add', 'dev', 'build', 'start'],
  yarn: ['test', 'run', 'install', 'add', 'dev', 'build', 'start'],
  bun: ['test', 'run', 'install', 'add', 'dev', 'build'],
  cargo: ['build', 'run', 'test', 'check', 'clippy', 'fmt', 'add', 'install'],
  go: ['build', 'run', 'test', 'mod', 'get', 'vet', 'fmt'],
  docker: ['build', 'run', 'compose', 'ps', 'exec', 'logs', 'push', 'pull', 'stop', 'images'],
  gh: ['pr', 'issue', 'run', 'repo', 'api', 'release', 'auth'],
  pip: ['install', 'uninstall', 'list', 'freeze'],
  uv: ['run', 'pip', 'add', 'sync', 'venv'],
  dotnet: ['build', 'run', 'test', 'add', 'restore', 'new'],
};
const ALIASES = { python3: 'python', py: 'python', pip3: 'pip', pwsh: 'powershell', i: 'install' };

/**
 * The known programs a shell command runs, e.g.
 * `cd app && FOO=1 npm test | tail -5` -> ["npm test"]. Programs after a pipe
 * only filter output, and "cd" only moves around, so neither counts.
 * @param {string} command
 * @returns {string[]}
 */
export function programsIn(command) {
  if (typeof command !== 'string') return [];
  const out = [];
  for (const segment of command.split(/&&|\|\||[;\n]/)) {
    const words = segment.split(/(?<!\|)\|(?!\|)/)[0].trim().split(/\s+/).filter(Boolean);
    while (words.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(words[0])) words.shift(); // FOO=bar cmd
    if (words[0] === 'sudo' || words[0] === 'time') words.shift();
    if (!words.length) continue;
    let name = words[0].replace(/^["'(]+/, '').toLowerCase().replace(/\.exe$/, '');
    if (!PROGRAMS.has(name) || name === 'cd') continue;
    name = ALIASES[name] ?? name;
    const sub = words[1]?.toLowerCase();
    if (sub && SUBCOMMANDS[name]?.includes(sub)) name += ' ' + (ALIASES[sub] ?? sub);
    out.push(name);
  }
  return out;
}
