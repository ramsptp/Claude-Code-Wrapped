# Claude Code Wrapped 🎁

[![npm version](https://img.shields.io/npm/v/wrappedclaudecode?color=b72216&label=npm)](https://www.npmjs.com/package/wrappedclaudecode)
[![npm downloads](https://img.shields.io/npm/dt/wrappedclaudecode?color=e3a824&label=downloads)](https://www.npmjs.com/package/wrappedclaudecode)
[![Tests](https://github.com/ramsptp/Claude-Code-Wrapped/actions/workflows/test.yml/badge.svg)](https://github.com/ramsptp/Claude-Code-Wrapped/actions/workflows/test.yml)
[![Node.js 18+](https://img.shields.io/node/v/wrappedclaudecode?color=162c5b)](package.json)
[![Zero dependencies](https://img.shields.io/badge/dependencies-0-e3a824)](package.json)
[![License: MIT](https://img.shields.io/badge/license-MIT-162c5b)](LICENSE)

**Your year with Claude Code, wrapped.** One command turns your Claude Code history into a Spotify Wrapped–style page and a card you can share.

```
npx wrappedclaudecode
```

**100% local.** Nothing is uploaded. The report is a single HTML file that can't even make network requests.

> **Use Codex or ChatGPT too?** There's a sibling project for that: [**Codex & GPT Wrapped**](#codex--chatgpt-wrapped) 👇

<p align="center">
  <img src="docs/images/card.png" width="420" alt="Example share card: My 2026 with Claude Code. I'm The Refactorer. Tokens 51.6M, Sessions 399, Days active 210, Longest streak 12 days, Favorite hour 10pm, Top tool Edit.">
</p>

<p align="center"><sub>Example card made from demo data. Yours shows your own numbers, never your project names.</sub></p>

## Codex & ChatGPT Wrapped

Same idea, for the other side of your AI life. [**Codex & GPT Wrapped**](https://github.com/ramsptp/Codex-GPT-Wrapped) turns your Codex sessions and ChatGPT conversations into a year in review, with five card styles, a Codex vs ChatGPT switch, and the same local-only privacy.

```
npx wrappedgpt
```

<p align="center">
  <a href="https://github.com/ramsptp/Codex-GPT-Wrapped">
    <img src="https://raw.githubusercontent.com/ramsptp/Codex-GPT-Wrapped/main/docs/demo-terminal.png" width="31%" alt="Codex & GPT Wrapped card in the Terminal style">
    <img src="https://raw.githubusercontent.com/ramsptp/Codex-GPT-Wrapped/main/docs/demo-zine.png" width="31%" alt="Codex & GPT Wrapped card in the Risograph Zine style">
    <img src="https://raw.githubusercontent.com/ramsptp/Codex-GPT-Wrapped/main/docs/demo-precision.png" width="31%" alt="Codex & GPT Wrapped card in the Precision style">
  </a>
</p>

<p align="center">
  <a href="https://github.com/ramsptp/Codex-GPT-Wrapped"><img src="https://img.shields.io/badge/GitHub-Codex%20%26%20GPT%20Wrapped-0b0e14?logo=github" alt="Codex & GPT Wrapped on GitHub"></a>
  <a href="https://www.npmjs.com/package/wrappedgpt"><img src="https://img.shields.io/npm/v/wrappedgpt?color=10a37f&label=npx%20wrappedgpt" alt="wrappedgpt on npm"></a>
</p>

## What you get

A scrolling report that opens in your browser, slide by slide:

| | |
|---|---|
| ![Your year at a glance: hours spent, days, sessions and projects](docs/images/slide-glance.png) | ![The big number: tokens, with sessions, prompts and days active](docs/images/slide-numbers.png) |
| ![Your rhythm: favorite hour and an hour-by-hour chart](docs/images/slide-rhythm.png) | ![Your manners: how often you said please, thanks and sorry](docs/images/slide-manners.png) |
| ![Your habits: how often Claude said you were absolutely right, and how often you said go on](docs/images/slide-habits.png) | ![Your bill: what your tokens would have cost at Claude API prices](docs/images/slide-bill.png) |
| ![Your footprint: a rough water and carbon range](docs/images/slide-footprint.png) | ![Your Claude Code personality](docs/images/slide-personality.png) |

- **Your year at a glance:** hours spent with Claude Code, days, sessions and projects, in context ("more than half of all days")
- **Big numbers:** tokens, sessions, prompts, days active, and tokens in copies of *War and Peace*
- **Your rhythm:** favorite hour of the day, weekdays vs weekends, holidays you spent with Claude, and a box to check your birthday
- **Longest streak**, busiest month and biggest day
- **Top tools, projects and models**, plus the commands Claude ran most ("npm test", "git status")
- **Deep work:** your longest session (active time) and lines changed
- **Your manners:** how often you said please, thanks and sorry, and how often you stopped Claude mid-reply
- **Your habits:** how often Claude said "You're absolutely right", how often you just said "go on", typed in ALL CAPS, swore, or said it still doesn't work, and how many words Claude wrote for each of yours
- **Your limits:** how many times you hit the 5-hour and weekly usage limits, and your worst day (only shown if you hit it)
- **Your bill:** what your tokens would have cost at Claude API list prices (most people pay a subscription, so it's a "what if")
- **Your footprint, roughly:** a water and carbon range based on published AI estimates, with the sources linked
- **Your personality:** The Bash Goblin, The Refactorer, The Night Shift, The Explorer and more, each with its own badge
- **A share card** (1080×1350, fits Instagram, X and LinkedIn) with a download button, your name and photo if you want them, and a checkbox to hide the "Get yours" line at the bottom

### Four styles

Switch between them with the picker in the top-right corner of the report. The page and the card both change, and the report remembers your pick.

| Zine | Parchment | Ember | Telemetry |
|---|---|---|---|
| ![Share card in the Zine style](docs/images/card-zine.png) | ![Share card in the Parchment style](docs/images/card-parchment.png) | ![Share card in the Ember style](docs/images/card-ember.png) | ![Share card in the Telemetry style](docs/images/card-telemetry.png) |

It also prints a summary in the terminal.

## Usage

Requires Node.js 18 or newer.

```
npx wrappedclaudecode                    # this year
npx wrappedclaudecode --year 2025        # another year
npx wrappedclaudecode --hide-projects    # "Project A, B, C…" instead of folder names
```

| Option | What it does |
|---|---|
| `--year <yyyy>` | Year to show (default: this year) |
| `--since <date>`, `--until <date>` | Custom date range, `YYYY-MM-DD` |
| `--hide-projects` | Hide project folder names in the report |
| `--dir <path>` | Claude Code data folder to read (found automatically otherwise) |
| `--out <file>` | Where to save the report (default: `~/.claude-code-wrapped/wrapped-<year>.html`) |
| `--no-open` | Save the report without opening the browser |
| `--no-words` | Don't count words in your prompts or Claude's replies (turns off the manners and habits slides) |
| `--style <name>` | Style to open in: `zine`, `parchment`, `ember` or `telemetry` |
| `--json` | Print the raw stats as JSON |
| `--no-archive` | Don't read or update the archive (see below) |
| `save` | Only update the archive: `npx wrappedclaudecode save` |

## ⚠️ Why your numbers might only cover a month

**Claude Code deletes session history older than 30 days** by default. Claude Code Wrapped digs out as much as it can from four places:

| Source | What it adds |
|---|---|
| Session files (`~/.claude/projects/`) | Full detail for the last ~30 days |
| The `/stats` cache (`~/.claude/stats-cache.json`) | Daily totals up to the last time you ran `/stats` |
| Prompt history (`~/.claude/history.jsonl`) | When and where you typed prompts in the terminal |
| `~/.claude.json` | Your first day ever and every project you've used |

The report always tells you how many days it's based on.

**To keep a full year for next time,** do either of these:

1. Add this to `~/.claude/settings.json`:
   ```json
   { "cleanupPeriodDays": 400 }
   ```
2. Or run `npx wrappedclaudecode save` about once a month. Each run saves daily counts to `~/.claude-code-wrapped/archive.json`, so they survive the cleanup.

## Privacy

- Everything runs on your computer. Nothing is sent anywhere.
- The report page has a strict Content-Security-Policy: it can't load or send anything over the network.
- It reads counts and timestamps. Your prompts, code and file contents are never saved or shown.
- For the manners and habits slides it counts a few words and phrases ("please", "go on", swear words, "You're absolutely right") and how many words you and Claude wrote, as it reads them, and keeps only the numbers. `--no-words` turns this off.
- For Claude's favorite commands it keeps only well-known program names from the commands Claude ran ("git", "npm test"). Anything else in a command, like your own scripts, folders or arguments, is dropped.
- The birthday box on the rhythm slide is checked inside the page. The date is never saved or sent.
- From `~/.claude.json` it reads only the stats fields, never your account details.
- The share card never shows project names. Use `--hide-projects` to hide them in the report too.
- The archive holds daily counts (including those word counts, program names and the API price estimate), model names and project folder paths, nothing else.
- Claude Code's own files are never modified.

## Troubleshooting

**"No Claude Code data folder found."** The tool looks in `$CLAUDE_CONFIG_DIR`, `~/.claude` and `~/.config/claude`. Point it at your folder with `--dir`.

**Using Claude Code inside WSL on Windows?** Your history lives in the Linux side. Run the tool inside WSL, or point at it from Windows:

```
npx wrappedclaudecode --dir \\wsl$\Ubuntu\home\<you>\.claude
```

**Numbers look low?** See [why your numbers might only cover a month](#️-why-your-numbers-might-only-cover-a-month).

## Development

```
git clone https://github.com/ramsptp/Claude-Code-Wrapped.git
cd Claude-Code-Wrapped
npm test                        # no dependencies to install
node bin/cli.js                 # run it on your own history
node scripts/make-demo.js       # build docs/demo/report.html from made-up data
                                # add #style=ember (or another style) to its address to preview a style
```

Claude Code's history files are an internal format, not a public API, so a Claude Code update may change them. The reader skips anything it doesn't recognize instead of crashing. If your numbers look off after an update, please [open an issue](https://github.com/ramsptp/Claude-Code-Wrapped/issues).

Ideas for new personalities are very welcome. They live in [`src/personality.js`](src/personality.js).

## License

[MIT](LICENSE). The embedded fonts (Bricolage Grotesque, DM Serif Text, DM Mono, Newsreader, Lato, Spline Sans Mono, Space Grotesk, Space Mono) are under the SIL Open Font License; see [`src/fonts/LICENSE.txt`](src/fonts/LICENSE.txt). The badges and styles started from designs made with Google Stitch.

Made with the help of [Claude Code](https://claude.com/claude-code). 🤖

<sub>Not affiliated with Anthropic. Claude and Claude Code are trademarks of Anthropic.</sub>
