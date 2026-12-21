# Changelog

## 1.5.0 (2026-12-21)

- New "Your limits" slide: how many times you hit the usage limit, split into 5-hour and weekly, and your worst day. It only appears if you hit it at least once. Retries within an hour count once.
- The terminal summary shows usage-limit hits too.
- One scroll, swipe or arrow key moves exactly one slide (Home and End jump to the ends). Slides taller than the screen scroll through first.
- The first page shows a "Scroll or press" hint with arrow keys.

## 1.4.1 (2026-12-21)

- The big-number slide shows the context Claude re-read before every reply as its own stat, and how many times over that is.
- The footprint tiles say which is water and which is CO₂e.
- The water line no longer lines up with the edge of a box or a paragraph.

## 1.4.0 (2026-12-21)

- Big numbers roll up as you scroll onto them, the footprint slide fills with water, and chai glasses rain down on the bill. With "reduce motion" turned on, everything just shows in place.

## 1.3.1 (2026-12-21)

- The birthday box asks only for the month and day, never the year.
- The bill compares to cups of chai (₹10 each, converted at the mid-market rate) instead of lattes, with the working shown under "How we got this".

## 1.3.0 (2026-12-21)

- **Your habits:** a new slide with how often Claude said "You're absolutely right", how often you just said "go on", typed in ALL CAPS, swore or said it still doesn't work, and how many words Claude wrote for each of yours.
- **Your bill:** what your tokens would have cost at Claude API list prices, with the prices linked.
- **Claude's favorite commands** on the tools slide (well-known program names only), **holidays** you spent with Claude, and a **birthday box** on the rhythm slide.
- The terminal summary adds "Absolutely right" and "At API prices".
- **Share card:** a checkbox to hide the "Get yours" line and repo link at the bottom of the card. The stats spread out to fill the space.

## 1.2.0 (2026-12-21)

- **Your year at a glance:** a new slide with hours spent with Claude Code, days, sessions and projects this year, and how often you used it.
- **More context:** "Where it started" is labelled all-time (and says "your second year together" when it applies), and slides compare numbers to things you know: copies of *War and Peace*, nights past midnight, printed pages.
- **Your manners:** how often you typed please, thanks and sorry, words typed, and times you stopped Claude mid-reply. Counted on your computer, numbers only; `--no-words` turns it off.
- **Your footprint, roughly:** a water and CO₂e range based on published AI estimates, with the sources linked.
- Fixed: "[Request interrupted by user]" notes were counted as prompts you typed.

## 1.1.0 (2026-12-20)

- **Four styles:** Zine, Parchment, Ember and Telemetry. Switch with the picker in the top-right corner of the report; it remembers your pick. `--style <name>` sets the one it opens in.
- **Personality badges** replace the emoji, drawn to match each style, so the card looks the same on every device.
- **Your name and photo on the card**, both optional. The photo is only drawn onto the card in your browser; nothing is uploaded.
- **New outro** with a link to the project on GitHub.
- Fonts are embedded in the report (open-licence, see `src/fonts/LICENSE.txt`), so it still works offline and loads nothing from the internet.

## 1.0.0 (2026-12-20)

- First release: `npx wrappedclaudecode` reads your local Claude Code history and makes a scrolling report and a share card.
