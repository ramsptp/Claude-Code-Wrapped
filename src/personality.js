/**
 * Pick one personality label from the stats. Rules are checked in order and
 * the first match wins, so the rarer, funnier labels come first.
 *
 * Tool rules only count when there is enough detail (50+ tool calls).
 */

const HOUR = 3600 * 1000;

/** @type {{ id: string, name: string, emoji: string, test: (s: any, t: Record<string, number>) => boolean, reason: (s: any, t: Record<string, number>) => string }[]} */
export const PERSONALITIES = [
  {
    id: 'night-shift',
    name: 'The Night Shift',
    emoji: '🌙',
    test: (s) => s.nightShare >= 0.4,
    reason: (s) => `${pct(s.nightShare)} of your prompts came between 10pm and 5am.`,
  },
  {
    id: 'bash-goblin',
    name: 'The Bash Goblin',
    emoji: '👺',
    test: (s, t) => t.__total >= 50 && top(s) === 'Bash' && share(t, 'Bash') >= 0.4,
    reason: (s, t) => `${pct(share(t, 'Bash'))} of Claude's tool calls were Bash commands.`,
  },
  {
    id: 'weekend-warrior',
    name: 'The Weekend Warrior',
    emoji: '⚔️',
    test: (s) => s.totals.messages >= 100 && s.weekend.weekendShare >= 0.5,
    reason: (s) => `${pct(s.weekend.weekendShare)} of your activity happened on weekends.`,
  },
  {
    id: 'marathoner',
    name: 'The Marathoner',
    emoji: '🏃',
    test: (s) => (s.longestSession?.durationMs ?? 0) >= 6 * HOUR,
    reason: (s) => `Your longest session ran for ${Math.round(s.longestSession.durationMs / HOUR)} hours.`,
  },
  {
    id: 'refactorer',
    name: 'The Refactorer',
    emoji: '🔧',
    test: (s, t) => t.__total >= 50 && (t.Edit ?? 0) >= 20 && (t.Edit ?? 0) >= 2 * (t.Write ?? 0),
    reason: (s, t) => `Claude edited existing files ${ratio(t.Edit, t.Write)}× more often than it wrote new ones.`,
  },
  {
    id: 'explorer',
    name: 'The Explorer',
    emoji: '🧭',
    test: (s, t) => t.__total >= 50 && reading(t) >= 1.5 * Math.max(1, writing(t)),
    reason: (s, t) => `Claude read and searched ${ratio(reading(t), writing(t))}× more than it changed.`,
  },
  {
    id: 'builder',
    name: 'The Builder',
    emoji: '🏗️',
    test: (s, t) => t.__total >= 50 && (t.Write ?? 0) >= 20 && (t.Write ?? 0) >= (t.Edit ?? 0),
    reason: () => 'Claude wrote more new files than it edited old ones.',
  },
  {
    id: 'early-bird',
    name: 'The Early Bird',
    emoji: '🐦',
    test: (s) => s.favoriteHour != null && s.favoriteHour >= 5 && s.favoriteHour <= 8,
    reason: (s) => `Your favorite hour was ${s.favoriteHour}am.`,
  },
];

export const DEFAULT_PERSONALITY = {
  id: 'collaborator',
  name: 'The Collaborator',
  emoji: '🤝',
  reason: () => 'A bit of everything: steady, balanced teamwork with Claude.',
};

/** @returns {{ id: string, name: string, emoji: string, reason: string }} */
export function pickPersonality(stats) {
  // All shown tools (not just the top 5); the total leaves out hidden app plumbing.
  const t = { ...stats.toolCounts };
  t.__total = Object.values(stats.toolCounts).reduce((a, b) => a + b, 0);
  for (const p of PERSONALITIES) {
    if (p.test(stats, t)) return { id: p.id, name: p.name, emoji: p.emoji, reason: p.reason(stats, t) };
  }
  const d = DEFAULT_PERSONALITY;
  return { id: d.id, name: d.name, emoji: d.emoji, reason: d.reason(stats, t) };
}

const top = (s) => s.topTools[0]?.name;
const share = (t, name) => (t.__total ? (t[name] ?? 0) / t.__total : 0);
const reading = (t) => (t.Read ?? 0) + (t.Grep ?? 0) + (t.Glob ?? 0);
const writing = (t) => (t.Edit ?? 0) + (t.Write ?? 0);
const pct = (x) => `${Math.round(x * 100)}%`;
const ratio = (a = 0, b = 0) => (b ? (a / b).toFixed(1).replace(/\.0$/, '') : String(a));
