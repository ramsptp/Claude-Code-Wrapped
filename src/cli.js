import { parseArgs } from 'node:util';
import { loadAll } from './sources/index.js';
import { notFoundHint } from './find.js';
import { mergeSources } from './merge.js';
import { readArchive, writeArchive, defaultArchivePath } from './archive.js';
import { computeStats } from './stats.js';
import { formatSummary } from './summary.js';

const HELP = `claude-code-wrapped: your year with Claude Code, wrapped.

Usage:
  npx claude-code-wrapped [options]
  npx claude-code-wrapped save        only update the archive

Options:
  --year <yyyy>        year to show (default: this year)
  --since <date>       start date, YYYY-MM-DD (overrides --year)
  --until <date>       end date, YYYY-MM-DD (overrides --year)
  --dir <path>         Claude Code data folder to read (default: found automatically)
  --hide-projects      show "Project A, B, C…" instead of folder names
  --json               print the raw stats as JSON
  --no-archive         don't read or update ~/.claude-code-wrapped/archive.json
  -h, --help           show this help

Everything runs on your computer. Nothing is uploaded.`;

async function main(argv) {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        year: { type: 'string' },
        since: { type: 'string' },
        until: { type: 'string' },
        dir: { type: 'string' },
        'hide-projects': { type: 'boolean', default: false },
        json: { type: 'boolean', default: false },
        archive: { type: 'string' }, // custom archive path (mainly for tests)
        'no-archive': { type: 'boolean', default: false },
        help: { type: 'boolean', short: 'h', default: false },
      },
    });
  } catch (err) {
    return fail(`${err.message}\n\n${HELP}`);
  }
  const { values: o, positionals } = parsed;
  if (o.help) return console.log(HELP), 0;

  const command = positionals[0] ?? 'show';
  if (!['show', 'save'].includes(command)) return fail(`Unknown command "${command}".\n\n${HELP}`);

  const range = resolveRange(o);
  if (range.error) return fail(range.error);

  const { checked, folders } = await loadAll({ dir: o.dir });
  if (!folders.length) return fail(notFoundHint(checked));

  const archivePath = o.archive ?? defaultArchivePath();
  const useArchive = !o['no-archive'];
  const archive = useArchive ? readArchive(archivePath) : null;
  const merged = mergeSources(folders, archive);

  let saved = null;
  if (useArchive) {
    try {
      saved = writeArchive(archivePath, merged);
    } catch (err) {
      console.error(`Warning: couldn't update the archive at ${archivePath}: ${err.message}`);
    }
  }

  if (command === 'save') {
    if (saved) console.log(`Saved ${saved.days} detailed days and ${saved.sessions} sessions to ${archivePath}`);
    return saved ? 0 : 1;
  }

  const stats = computeStats(merged, { since: range.since, until: range.until, hideProjects: o['hide-projects'] });
  if (o.json) {
    console.log(JSON.stringify(stats, null, 2));
  } else {
    console.log(formatSummary(stats, { color: process.stdout.isTTY && !process.env.NO_COLOR }));
  }
  return 0;
}

export function resolveRange(o, now = new Date()) {
  const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
  if (o.year && !/^\d{4}$/.test(o.year)) return { error: `--year must look like 2026, got "${o.year}".` };
  const year = o.year ?? String(now.getFullYear());
  const since = o.since ?? `${year}-01-01`;
  const until = o.until ?? `${year}-12-31`;
  if (!isDate(since)) return { error: `--since must look like 2026-01-31, got "${since}".` };
  if (!isDate(until)) return { error: `--until must look like 2026-12-31, got "${until}".` };
  if (since > until) return { error: `--since (${since}) is after --until (${until}).` };
  return { since, until };
}

function fail(message) {
  console.error(message);
  return 1;
}

export { main };
