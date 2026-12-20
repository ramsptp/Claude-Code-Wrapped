import fs from 'node:fs';
import readline from 'node:readline';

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
 * No prompt text, code or file contents are kept.
 *
 * @param {string} file
 * @returns {Promise<SessionData>}
 *
 * @typedef {object} SessionData
 * @property {string} file
 * @property {Prompt[]} prompts           prompts the person typed
 * @property {Reply[]} replies            one entry per assistant message (deduplicated)
 * @property {Record<string, CostState>} costs  latest cost-state per sessionId
 * @property {number} badLines
 *
 * @typedef {{ ts: number, sessionId: string|null, project: string|null }} Prompt
 * @typedef {{ ts: number, sessionId: string|null, project: string|null, model: string|null,
 *             usage: Usage, tools: string[], sidechain: boolean }} Reply
 * @typedef {{ input: number, output: number, cacheRead: number, cacheWrite: number }} Usage
 * @typedef {{ linesAdded: number, linesRemoved: number, durationMs: number, startTime: number|null }} CostState
 */
export async function readSessionFile(file) {
  const prompts = [];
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
      if (isTypedPrompt(rec)) {
        const ts = toMs(rec.timestamp);
        if (ts != null) prompts.push({ ts, sessionId: rec.sessionId ?? null, project: rec.cwd ?? null });
      }
    } else if (rec.type === 'assistant') {
      const msg = rec.message;
      if (!msg || typeof msg !== 'object') continue;
      const ts = toMs(rec.timestamp);
      if (ts == null) continue;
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
          sidechain: rec.isSidechain === true,
        };
        replies.set(id, r);
      }
      mergeUsage(r.usage, msg.usage);
      if (Array.isArray(msg.content)) {
        for (const block of msg.content) {
          if (block && block.type === 'tool_use' && typeof block.name === 'string') r.tools.push(block.name);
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

  return { file, prompts, replies: [...replies.values()], costs, badLines };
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
