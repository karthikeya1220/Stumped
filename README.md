# STUMPED — Daily IPL Cricket Games

**STUMPED** is a daily Indian Premier League (IPL) cricket trivia and puzzle arena built with **MERN + Next.js**, backed by **MongoDB** with 811 IPL players, 19 seasons (2008–2026), and 72 fact-checked trivia questions.

## Game Modes

- **IPL Player Wordle** — Deduce the mystery IPL cricketer in 6 guesses across nation, role, franchise, debut, titles, and caps, with a live deduction helper and Scout Hints (`30 CR`).
- **3×3 Immaculate Grid** — Fill all 9 franchise/milestone intersections with 9 distinct players, featuring global pick rarity %, Extra Life (`40 CR`), and unlimited replay rounds.
- **Franchise Path** — Identify the cricketer from their chronological IPL franchise stints.
- **Daily Dugout Trivia** — 10-question daily quiz with streak multipliers and keyboard shortcuts (`A–D` / `1–4`).
- **Title Run Dynasty** — Spin the Franchise & Season reel, draft an **11-player Playing XI** from real team-year rosters, stack Role Fit & Franchise Chemistry bonuses, pick a Captain, and simulate a 14-match season + Playoffs.
- **IPL Mega Auction** — Build a squad under purse limits with Right-to-Match (RTM) and hidden-sixes challenges.
- **10s Blitz** — Rapid-fire Higher or Out stat duels with Second Chance revives.
- **Daily Quests, Standings & Archive** — Daily Sweep bonus (`+500 DP`), immutable DP ledger leaderboards, career stats, and the 2008–2026 IPL Champions & Cap Winners archive.

## Tech Stack

- **Frontend (`./web`):** Next.js 15 (App Router), React 19, TypeScript, PWA manifest
- **Backend (`./server` & `./api`):** Node.js (`>=22.5.0`), Express 5, Mongoose 8, `scrypt` + cookie/Bearer token auth
- **Database:** MongoDB (`mongodb://127.0.0.1:27017/stumped`)

## Getting Started

### 1. Prerequisites
- Node.js `>=22.5.0`
- MongoDB running locally on port `27017` (or set `MONGODB_URI` in `.env`)

### 2. Install & Seed
```bash
npm install
npm --prefix web install
npm run seed
```

### 3. Run in Development
Start the Express + MongoDB API (`http://localhost:3000`):
```bash
npm run dev
```
In a second terminal, start the Next.js frontend (`http://localhost:3001`):
```bash
npm run dev:web
```
Open **http://localhost:3001**.

### 4. Production Build
```bash
npm run build:web
npm start
```

## Project Structure

```text
server/           # Express 5 + Mongoose API & game engines (port 3000)
web/              # Next.js 15 App Router frontend (port 3001)
api/              # Vercel serverless entrypoint -> server/app.js
scripts/          # Cricsheet dataset builder
test/             # Game engine unit tests (node --test)
```

## Tests

```bash
npm test
```
