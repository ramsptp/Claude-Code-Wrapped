# Contributing

Thanks for helping make Claude Code Wrapped better. Ideas, bug reports and pull requests are all welcome.

## Quick start

```
git clone https://github.com/ramsptp/Claude-Code-Wrapped.git
cd Claude-Code-Wrapped
npm test                        # no dependencies to install
node bin/cli.js                 # run it on your own history
node scripts/make-demo.js       # build docs/demo/report.html from made-up data
```

Requires Node.js 18 or newer. The project has **zero dependencies**, and we'd like to keep it that way.

## Ways to help

### Suggest a personality

Personalities are the most fun thing to add. Open a [personality suggestion](https://github.com/ramsptp/Claude-Code-Wrapped/issues/new?template=personality.yml), or add one yourself:

1. Add an entry to `PERSONALITIES` in [`src/personality.js`](src/personality.js): an `id`, a `name`, an `emoji` (used in the terminal), a `test` and a `reason`.
2. Rules are checked in order and the first match wins, so put rarer labels earlier.
3. `test` gets the stats and the tool counts. Tool-based rules should require `t.__total >= 50`, so a handful of tool calls doesn't decide someone's personality.
4. `reason` is the one-line explanation shown under the name. Write it in plain words, with the number that earned it.
5. Add a badge drawing for the new `id` to `BADGES` in [`src/template.html`](src/template.html). It's a 140×140 SVG using four color slots: `{P}` paper, `{I}` ink, `{R}` second ink, `{G}` third ink. Without one, the page falls back to the Collaborator badge.
6. Add a test in [`test/stats.test.js`](test/stats.test.js).

### Report numbers that look wrong

Claude Code's history files are an internal format that can change between versions. If your numbers look off, open a [wrong numbers report](https://github.com/ramsptp/Claude-Code-Wrapped/issues/new?template=wrong-numbers.yml).

### Fix a bug or add a feature

For anything bigger than a small fix, open an issue first so we can agree on the approach.

## Ground rules

**Privacy comes first.** This tool reads people's coding history, so:

- Never store, print or show prompt text, code or file contents. Read what's needed, keep only counts.
- The report must stay a single HTML file that loads nothing from the internet. Its Content-Security-Policy blocks network requests; don't loosen it.
- Never write to Claude Code's own files.
- The share card must never show project names.

**Keep it plain.** Plain Node.js ES modules, no build step, no dependencies. Tests use the built-in `node --test`.

**Test it.** `npm test` must pass. Changes to the page should be checked in all four styles (add `#style=zine`, `#style=parchment`, `#style=ember` or `#style=telemetry` to the report's address).

## Pull requests

- One change per pull request, with a short description of what and why.
- If someone helped with the idea or the code, credit them by adding a line at the end of the commit message:
  `Co-authored-by: Their Name <their-github-email>`

By contributing, you agree that your contribution is licensed under the [MIT License](LICENSE).
