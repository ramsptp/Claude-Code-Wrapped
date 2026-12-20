# Changelog

## 1.1.0 (2026-12-20)

- **Four styles:** Zine, Parchment, Ember and Telemetry. Switch with the picker in the top-right corner of the report; it remembers your pick. `--style <name>` sets the one it opens in.
- **Personality badges** replace the emoji, drawn to match each style, so the card looks the same on every device.
- **Your name and photo on the card**, both optional. The photo is only drawn onto the card in your browser; nothing is uploaded.
- **New outro** with a link to the project on GitHub.
- Fonts are embedded in the report (open-licence, see `src/fonts/LICENSE.txt`), so it still works offline and loads nothing from the internet.

## 1.0.0 (2026-12-20)

- First release: `npx wrappedclaudecode` reads your local Claude Code history and makes a scrolling report and a share card.
