# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary users:** IPL cricket fans—from casual matchday followers to stat-literate supporters—playing daily 2–5 minute puzzle sessions on mobile web, desktop browsers, or the Capacitor-wrapped iOS/Android app.
- **Core job:** Test IPL player, franchise, and milestone knowledge across daily puzzles, compare rarity and scores with friends, and build streaks.

## Product Purpose

Stumped is a daily Indian Premier League (IPL) cricket trivia and puzzle arena. Success means players can reliably complete daily boards without dead ends while competitive players have deep room to differentiate through rare picks, streaks, and multi-mode mastery.

## Positioning

Unlike small-roster sports grids, Stumped runs on a server-authoritative Cricsheet 2008–2026 dataset of 1,000+ IPL players across multiple interconnected daily modes (Wordle, 3×3 Immaculate Grid, Franchise Path, Trivia, Title Run Dynasty, Blitz, and Auction) linked by a shared DP/CR economy and Daily Sweep loop.

## Operating Context

- **Session cadence:** Quick daily check-ins (single-board completion, Daily Sweep across modes) and replay rounds.
- **Input environments:** Touch-first mobile web / Capacitor iOS & Android (`web/capacitor.config.ts`), plus keyboard-driven desktop play (`1`–`9` grid selection, `A`–`D` / `1`–`4` trivia, `Esc` modal dismissal).
- **Social loop:** Text/emoji grid summary sharing (`shareResult`) and global DP leaderboards.

## Capabilities and Constraints

- **Server-authoritative validation:** Answer keys and eligibility checks stay on the server (`server/game/`), never exposed to the browser.
- **Verified solvability:** 3×3 Grid boards are validated at load time via bipartite matching (`SOLVABLE_BOARDS` in `server/data/grid-boards.js`) so every board has 9 distinct valid answers.
- **Dataset:** Cricsheet 2008–2026 IPL player, season, and trivia data (`server/data/players.json`, `seasons.json`, `trivia.json`).
- **Economy & Progression:** Shared Credits (`CR`) for in-game lifelines (e.g., `+1 Life` at 40 CR, Scout Hints) and Dugout Points (`DP`) for streaks, Daily Sweep, and leaderboards.
- **Audio & Feedback:** Optional Web Audio SFX and win confetti (`web/src/lib/audio.ts`) with mute support.

## Brand Commitments

- **Name:** Stumped (`com.stumped.ipl`).
- **Voice:** Crisp, factual IPL cricket terminology (franchises, caps, debuts, playing XI, rarity %) without generic filler.
- **Assets:** Official franchise SVGs in `web/public/logos/` and app icons in `web/public/`.

## Evidence on Hand

- `README.md` — product overview, mode descriptions, and local dev setup (`http://localhost:3001` web, `http://localhost:4000` API).
- `web/src/app/` — Next.js App Router pages for `grid`, `wordle`, `path`, `trivia`, `titlerun`, `blitz`, `auction`, `challenges`, `leaderboard`, and `archive`.
- `server/game/` and `server/data/` — server-authoritative game logic and Cricsheet 2008–2026 dataset.
- `test/game.test.js` — game engine unit tests.
- *Absence:* No public user testimonials, external benchmarks, or live analytics claims are recorded; do not fabricate them.

## Product Principles

1. **Fair floor, high ceiling:** Every daily board must be completable by engaged IPL fans, while rarity percentages and streak multipliers reward deep cricket knowledge.
2. **Server-truthful:** Never leak answer keys or fabricate stats; all eligibility, rarity, and scores come from the server engine.
3. **Zero-friction daily ritual:** Fast load, clear rules, and full keyboard + touch parity so a round finishes in minutes.
4. **Shared arena economy:** Progress, CR lifelines, and DP rewards connect all modes into one cohesive daily habit.
