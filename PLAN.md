# Claude Code Wrapped: Plan

A "Spotify Wrapped" for your year with Claude Code. Run one command and get a good-looking page with your stats, plus a card you can share.

```
npx wrappedclaudecode
```

Everything runs locally. Nothing is uploaded.

**Goals:** 16+ stars (Starstruck) and your first GitHub achievements along the way.
**Launch target:** before December 27, 2026.

---

## 1. What it shows

**Big numbers**
- Sessions, messages you sent, and total tokens (input, output and cache)
- Days active and longest daily streak
- Busiest month and busiest day
- First day ever with Claude Code, and number of projects

**Habits**
- Favorite hour, with a label such as "Night Owl" (after midnight) or "Early Bird" (before 8am)
- Weekday vs weekend split
- Longest single session, by duration and by messages

**What you did**
- Top 5 tools (Bash, Edit, Read, Write…) with counts
- Top projects
- Most-used model
- Lines added and removed

**Personality**: one label picked from your stats, for example:
- *The Bash Goblin*: Bash is your top tool by a wide margin
- *The Refactorer*: lots of Edit calls compared with Write calls
- *The Explorer*: Read and Grep calls outnumber edits
- *The Night Shift*: more than 40% of activity after 10pm
- *The Marathoner*: you have very long sessions

**Share card**: a 1080×1350 image (fits Instagram, X and LinkedIn) with the 4–5 best stats, your label, and a small "made with claude-code-wrapped" footer. Saved with a "Download card" button.

**Data coverage line**: the report says how much history it found, for example "Based on 120 days of activity since Feb 18". Stats that only cover the last ~30 days (tools, lines changed) are labeled.

---

## 2. Where the data comes from

### 2.1 Finding the data folder

Where Claude Code was installed doesn't matter (npm, native installer or desktop app): they all write to the same data folder in the home directory. Check these in order and use every one that exists:

1. `--dir <path>`, if given
2. the `CLAUDE_CONFIG_DIR` environment variable (used to move the folder or keep several accounts)
3. `~/.claude` (the default; `os.homedir()` gives the right home path on every OS)
4. `~/.config/claude` (some setups use this location)

**WSL blind spot:** on Windows, people who run Claude Code inside WSL keep their data in the Linux home folder. If nothing is found, say where the tool looked and suggest `--dir \\wsl$\Ubuntu\home\<user>\.claude`.

### 2.2 The four sources

| Source | Gives | Covers |
|---|---|---|
| `<data>/projects/<project>/<session>.jsonl` (session files) | everything: tokens, tools, times, projects, models, lines | last ~30 days (Claude Code deletes older ones) |
| `<data>/stats-cache.json` (behind `/stats`) | daily messages, sessions, tool calls; tokens per model per day; hour counts; longest session; first session date | up to the last time `/stats` ran |
| `<data>/history.jsonl` | the time and project of each prompt typed in the terminal CLI | long-lived, but the desktop app doesn't seem to write to it |
| `~/.claude.json` (in the home folder, not inside `.claude/`) | `firstStartTime`, `numStartups`, every project ever used, and stats for the *last* session of each project | all time |

**Session files:** the useful fields are:

| Field | Used for |
|---|---|
| `timestamp` | dates, hours, streaks, session length |
| `type` (`user` / `assistant`) | counting messages |
| `cwd` | project names |
| `sessionId` | grouping into sessions |
| `message.model` | most-used model |
| `message.usage` | tokens |
| `message.content[]` where `type: "tool_use"` | tool counts (`name`) |

**`~/.claude.json` also holds account details.** Read only the stats fields listed above. Never print, save or include anything else from it.

**Merging:** combine by day. Use full detail from session files where they exist, and fill older days from the stats cache and prompt history. Count each day once.

### 2.3 Our own archive, so data survives cleanup

`/stats` and our tool have the same weakness: both read session files, which are deleted after 30 days. If neither runs for months, those months are gone for good.

So every run saves a small per-day summary (counts only, no prompt text, code or file contents) to `~/.claude-code-wrapped/archive.json`, merged with earlier runs. `npx wrappedclaudecode save` does only this step, so people can run it once a month or from a Claude Code hook (a link to the hooks pack later).

Never write to Claude Code's own files, including `stats-cache.json`.

The README also suggests `"cleanupPeriodDays": 400` in `~/.claude/settings.json` to keep a full year of sessions.

### 2.4 Checked and skipped

- **Desktop app folder** (Windows `%APPDATA%\Claude`, macOS `~/Library/Application Support/Claude`): `claude-code-sessions/` has session titles and turn counts, and `plan-usage-history.json` has plan-limit usage samples. Both only go back to when the app was installed. Possible later extras.
- **Not useful:** `file-history`, `backups`, `sessions`, `shell-snapshots`, `cache`, `state`, `telemetry` (temporary or recent only).

### 2.5 Gotchas

- **These are internal files, not an official API.** Session files contain many other record types. Skip anything unrecognized and never crash on a bad line or a missing file.
- **Repeated records:** one reply can show up across several lines. Count tokens once per `message.id`.
- **Windows, macOS and Linux:** always use `path.join`. Test on Windows first, since that's the dev machine.

---

## 3. Tech

- Plain Node.js (ES modules), **no dependencies**, Node 18+. `npx` starts fast and there's nothing to audit.
- Output is **one self-contained HTML file** (inline CSS and JS) that opens in the default browser. The share card is drawn on a `<canvas>` and downloaded as a PNG, so the CLI needs no image library.
- A short summary also prints in the terminal.
- Tests use Node's built-in runner (`node --test`) with small made-up `.jsonl` files. Never use real history as test data.

**Options**

| Option | Does |
|---|---|
| `--hide-projects` | replaces project names with "Project A, B, C…" on the page and card |
| `--year 2026`, `--since`, `--until` | date range |
| `--dir <path>` | data folder to read |
| `--json` | prints raw stats |
| `--no-open` | writes the file without opening the browser |
| `save` | updates the archive only |

**Layout**
```
bin/cli.js          tiny entry point for npx
src/cli.js          reads options, runs everything
src/find.js         finds the data folder(s) and files
src/sources/        one reader per source: sessions, stats-cache, history, claude-json
src/merge.js        combines sources by day; groups subfolders into projects; active session time
src/archive.js      reads and updates ~/.claude-code-wrapped/archive.json
src/stats.js        days → stats object (pure functions, easy to test)
src/personality.js  stats → label
src/summary.js      stats → terminal text
src/report.js       stats → HTML string
src/template.html   the page design and card drawing
src/open.js         opens the report in the default browser
test/               fixtures and tests
```

---

## 4. Workflow with the GitHub CLI

**One-time setup** (you do this; it signs in to your account):
```powershell
gh auth login
```
`gh` was installed after the Claude app started, so this session doesn't find it by name yet. I can call it by its full path in the meantime, and restarting the app fixes it.

**Repo:** https://github.com/ramsptp/Claude-Code-Wrapped (already created).

**Each feature:**
```powershell
git switch -c feat/sources
# ...work, commit...
git push -u origin feat/sources
gh pr create --fill
gh pr merge --squash --delete-branch
```

**Who does what:** Claude writes the code, commits, pushes the branch and opens the PR. **You do every achievement step yourself** (merging, issues, Discussions). When we reach one, Claude tells you exactly what to do.

---

## 5. Build order: each step is one PR

| # | Branch | What's in it | Achievement |
|---|---|---|---|
| 0 | `main` (first commit) | README stub, MIT LICENSE, `.gitignore`, `package.json`, this plan | Quickdraw (see 6) |
| 1 | `feat/sources` | `find.js` + all four source readers, test fixtures, tests | YOLO |
| 2 | `feat/stats` | `merge.js`, `archive.js`, `stats.js`, `personality.js`, terminal summary | Pull Shark |
| 3 | `feat/report` | HTML report, opening it in the browser | |
| 4 | `feat/share-card` | canvas card and download button | |
| 5 | `docs/launch` | README with a GIF, privacy section, `cleanupPeriodDays` tip, `npm publish` | |

**Rough schedule:** PRs 0–2 on Dec 20–21, PRs 3–4 on Dec 22–23, launch on Dec 24–25.

---

## 6. Achievements plan

You do these yourself. Claude tells you the steps when each one comes up.

| Achievement | When | How (with `gh`) |
|---|---|---|
| **Quickdraw** | right after the first push | `gh issue create --title "Add repo topics"`, add the topics (launch plan step 2), then `gh issue close 1` within 5 minutes |
| **YOLO** | any PR | Merging your own PRs without review did **not** unlock it. GitHub doesn't publish the rule; most reports say you must **request a review** from a collaborator, then merge before they review. Add a friend as a collaborator, request their review on a PR, merge it straight away |
| **Pull Shark** (bronze) | PR #2 | 2 merged PRs. Silver at 16 and gold at 128, so keep using PRs on later projects (the hooks pack too) |
| **Pair Extraordinaire** | any PR | a merged PR with a commit carrying a `Co-authored-by:` line naming another GitHub user. My commits credit Claude, but GitHub may not count that. The sure way: a friend contributes something small, like a personality label idea, and you credit them |
| **Starstruck** | after launch | 16 stars (see launch plan) |
| **Galaxy Brain** | after launch | `gh repo edit --enable-discussions`, then answer people's questions. Need 2 answers marked as accepted |
| **Public Sponsor** | any time (optional) | sponsor any open-source developer through GitHub Sponsors, starting at $1 |

### Launch plan (for Starstruck)
1. **README first:** a GIF of the report at the very top, the one-line `npx` command, and a "100% local, nothing uploaded" note.
2. **Repo topics:** `gh repo edit --add-topic claude-code,claude,anthropic,wrapped,year-in-review,cli,developer-tools`
3. **Post your own card** on X and LinkedIn with the repo link.
4. **Share it** on r/ClaudeAI, the Claude Discord, and Hacker News ("Show HN: Claude Code Wrapped").
5. **The card footer** points back to the repo every time someone shares it.

---

## 7. Version 1.2 plan: context, footprint and fun stats

All three passes were built together in one PR (`feat/context-footprint-fun`).

Shipped in 1.1.0: four styles with a picker, personality badges, name and photo on the card, new outro.

### 7.1 Context (PR 1)
- **"Where it started" is all-time, and says so.** The first-use date can be before this year. If it is: "You've been using Claude Code since March 2025. This is your second year together." The startup and folder counts get an "all time" label.
- **New slide after it: "Your 2026 at a glance".** Hours spent this year (the sum of active session time, breaks over 30 min left out), days active, sessions, and projects touched *this year*, plus a comparison ("about 1 day in 15"). If only ~30 days of detail survived, say it here.
- **A context pass on every slide:** this year vs. all time, and a comparison next to each big number.
- Needs new totals in `stats.js`: active time for the year and projects in range.

### 7.2 Footprint slide (PR 2)
- Water and carbon as a **range**, labelled an estimate. There is no official per-token figure for Claude, and public estimates vary widely.
- Check the published figures before building (candidates: Google's 2025 per-prompt figures for Gemini, Mistral's life-cycle study) and link the sources in a "how we got this" note.
- Equivalents: cups of tea, phone charges, minutes of video streaming, km driven.
- Not on the share card, so rough estimates aren't passed around as facts.

### 7.3 Fun stats (PR 3)
- From data already read: tokens as copies of a long novel, lines added as a stack of printed pages, hours as movies or flights, nights with sessions after midnight.
- **Interruptions:** "You interrupted Claude 47 times", from the interruption markers in session files.
- **Word counts (approved):** how often the user typed *please*, *thanks* and *sorry*.
  - Counted locally from a fixed word list. Prompt text is never stored or shown; only the counts are kept, in the report and the archive.
  - A `--no-words` option turns it off. The README privacy section says exactly what is counted.
  - Tests use the fixture prompts to check no prompt text reaches the report.

### 7.4 Release 1.2.0 (PR 4)
Version bump and changelog. The user merges and runs `npm publish`, as for 1.1.0.

---

## 8. Later ideas
- Desktop app extras: session titles, plan-limit usage
- Compare with last year (from the archive)
- A GitHub Action that posts your Wrapped to your profile README
- Auto-run `save` from a Claude Code hook (in the hooks pack)
