import fs from 'node:fs';
import readline from 'node:readline';
import { countWords, countClaude } from '../words.js';
import { programsIn } from '../commands.js';

/**
 * Read one session file (.jsonl) into simple, private-safe facts.
 *
 * Session files are Claude Code's internal format, not a public API, and
 * contain many record types. Only these are used:
 *   - "user" records that are prompts the person typed
 *   - "assistant" records (model, token usage, tool calls)
 *   - "cost-state" records (lines added / removed, running totals)
 * Everything else, including bad lines, is skipped.
 *
 * No prompt text, code or file contents are kept. With { words: true },
 * each prompt gets word counts, and each reply counts the words Claude wrote
 * (numbers only). Bash tool calls keep only well-known program names
 * ("git", "npm test"), never the rest of the command.
 *
 * @param {string} file
 * @param {{ words?: boolean }} [opts]
 * @returns {Promise<SessionData>}
 *
 * @typedef {object} SessionData
 * @property {string} file
 * @property {Prompt[]} prompts           prompts the person typed
 * @property {Reply[]} replies            one entry per assistant message (deduplicated)
 * @property {{ ts: number, sessionId: string|null }[]} interruptions  times the person stopped Claude mid-reply
 * @property {{ ts: number, sessionId: string|null, kind: 'hour'|'weekly'|null }[]} limitHits  Claude Code's "usage limit reached" notes
 * @property {Record<string, CostState>} costs  latest cost-state per sessionId
 * @property {number} badLines
 *
 * @typedef {{ ts: number, sessionId: string|null, project: string|null, words?: import('../words.js').WordCounts }} Prompt
 * @typedef {{ ts: number, sessionId: string|null, project: string|null, model: string|null,
 *             usage: Usage, tools: string[], programs: string[], sidechain: boolean,
 *             words?: { claudeWords: number, absolutelyRight: number } }} Reply
 * @typedef {{ input: number, output: number, cacheRead: number, cacheWrite: number }} Usage
 * @typedef {{ linesAdded: number, linesRemoved: number, durationMs: number, startTime: number|null }} CostState
 */
export async function readSessionFile(file, { words = false } = {}) {
  const prompts = [];
  const interruptions = [];
  const limitHits = [];
  const replies = new Map(); // message.id -> Reply
  const costs = {};
  let badLines = 0;
  let anon = 0;

  const stream = fs.createReadStream(file, { encoding: 'utf8' });
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });

  for await (const line of rl) {
    if (!line) continue;
    let rec;
    try {
      rec = JSON.parse(line);
    } catch {
      badLines++;
      continue;
    }
    if (!rec || typeof rec !== 'object') continue;

    if (rec.type === 'user') {
      if (isInterruption(rec)) {
        const ts = toMs(rec.timestamp);
        if (ts != null) interruptions.push({ ts, sessionId: rec.sessionId ?? null });
      } else if (isTypedPrompt(rec)) {
        const ts = toMs(rec.timestamp);
        if (ts == null) continue;
        const p = { ts, sessionId: rec.sessionId ?? null, project: rec.cwd ?? null };
        if (words) p.words = countWords(promptText(rec));
        prompts.push(p);
      }
    } else if (rec.type === 'assistant') {
      const msg = rec.message;
      if (!msg || typeof msg !== 'object') continue;
      const ts = toMs(rec.timestamp);
      if (ts == null) continue;
      if (isLimitHit(rec)) {
        limitHits.push({ ts, sessionId: rec.sessionId ?? null, kind: limitKind(promptText(rec)) });
        continue;
      }
      // One reply can be split over several lines that share message.id.
      const id = msg.id ?? `anon-${anon++}`;
      let r = replies.get(id);
      if (!r) {
        r = {
          ts,
          sessionId: rec.sessionId ?? null,
          project: rec.cwd ?? null,
          model: typeof msg.model === 'string' ? msg.model : null,
          usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          tools: [],
          programs: [],
          sidechain: rec.isSidechain === true,
        };
        if (words) r.words = { claudeWords: 0, absolutelyRight: 0 };
        replies.set(id, r);
      }
      mergeUsage(r.usage, msg.usage);
      if (Array.isArray(msg.content)) {
        for (const block of msg.content) {
          if (block && block.type === 'tool_use' && typeof block.name === 'string') {
            r.tools.push(block.name);
            if (block.name === 'Bash') r.programs.push(...programsIn(block.input?.command));
          } else if (words && block && block.type === 'text' && typeof block.text === 'string') {
            const c = countClaude(block.text);
            r.words.claudeWords += c.claudeWords;
            r.words.absolutelyRight = Math.max(r.words.absolutelyRight, c.absolutelyRight);
          }
        }
      }
    } else if (rec.type === 'cost-state') {
      const sid = rec.sessionId;
      if (!sid) continue;
      const next = {
        linesAdded: num(rec.totalLinesAdded),
        linesRemoved: num(rec.totalLinesRemoved),
        durationMs: num(rec.totalDuration),
        startTime: toMs(rec.startTime),
      };
      // Totals only grow within a session, so keep the largest.
      const prev = costs[sid];
      if (!prev || next.linesAdded + next.linesRemoved + next.durationMs >= prev.linesAdded + prev.linesRemoved + prev.durationMs) {
        costs[sid] = next;
      }
    }
  }

  return { file, prompts, replies: [...replies.values()], interruptions, limitHits, costs, badLines };
}

/**
 * Claude Code's own note that a usage limit was hit, written as an error reply
 * (for example "5-hour limit reached ∙ resets 3pm" or "Claude AI usage limit
 * reached|1745870400"). Only error replies are checked, so Claude talking about
 * limits never counts.
 */
export function isLimitHit(rec) {
  const msg = rec.message;
  if (rec.isApiErrorMessage !== true && msg?.model !== '<synthetic>') return false;
  return LIMIT_RE.test(promptText(rec));
}
/** Which limit a note is about: the 5-hour one, a weekly one, or (older notes) it doesn't say. */
export function limitKind(text) {
  if (/weekly|week\b/i.test(text)) return 'weekly';
  if (/\b5[- ]?hour|\bhourly|\bsession limit/i.test(text)) return 'hour';
  return null;
}
const LIMIT_RE = /usage limit reached|limit reached\s*[∙·•|]|(?:hour|weekly|session|daily|opus|sonnet)\b[^\n]{0,20}\blimit reached|hit your (?:usage )?limit/i;

/** Claude Code's note that the person stopped a reply ("[Request interrupted by user]"). */
export function isInterruption(rec) {
  return /^\[Request interrupted by user/.test(promptText(rec).trim());
}

function promptText(rec) {
  const c = rec.message?.content;
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) return c.filter((b) => b && b.type === 'text' && typeof b.text === 'string').map((b) => b.text).join('\n');
  return '';
}

/** A "user" record that is something the person typed (not a tool result or system note). */
export function isTypedPrompt(rec) {
  if (rec.isMeta || rec.isCompactSummary || rec.toolUseResult) return false;
  const c = rec.message?.content;
  if (typeof c === 'string') return c.trim().length > 0;
  if (Array.isArray(c)) {
    if (c.length === 0) return false;
    return c.every((b) => b && (b.type === 'text' || b.type === 'image'));
  }
  return false;
}

/** Same reply on several lines repeats usage, sometimes growing: keep the largest of each field. */
function mergeUsage(into, u) {
  if (!u || typeof u !== 'object') return;
  into.input = Math.max(into.input, num(u.input_tokens));
  into.output = Math.max(into.output, num(u.output_tokens));
  into.cacheRead = Math.max(into.cacheRead, num(u.cache_read_input_tokens));
  into.cacheWrite = Math.max(into.cacheWrite, num(u.cache_creation_input_tokens));
}

function num(v) {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
}

function toMs(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const t = Date.parse(v);
    return Number.isNaN(t) ? null : t;
  }
  return null;
}
