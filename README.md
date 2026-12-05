# STUMPED — Daily IPL Cricket Games

**STUMPED** is a daily Indian Premier League (IPL) cricket trivia and puzzle arena built with **MERN + Next.js** (`./app`), backed by **MongoDB** with 811 IPL players, 19 seasons (2008–2026), and 72 fact-checked trivia questions.

## Game Modes

- **IPL Player Wordle** — Deduce the mystery IPL cricketer in 6 guesses across nation, role, franchise, debut, titles, and caps, with a live deduction helper and Scout Hints (`30 CR`).
- **3×3 Immaculate Grid** — Fill all 9 franchise/milestone intersections with 9 distinct players, featuring global pick rarity %, Extra Life (`40 CR`), and unlimited replay rounds.
- **Franchise Path** — Identify the cricketer from their chronological IPL franchise stints.
- **Daily Dugout Trivia** — 10-question daily quiz with streak multipliers and keyboard shortcuts (`A–D` / `1–4`).
- **Title Run Dynasty** — Spin the Franchise & Season reel, draft an **11-player Playing XI** from real team-year rosters, stack Role Fit & Franchise Chemistry bonuses, pick a Captain, and simulate a 14-match season + Playoffs.
- **Daily Quests, Standings & Archive** — Daily Sweep bonus (`+500 DP`), immutable DP ledger leaderboards, career stats, and the 2008–2026 IPL Champions & Cap Winners archive.

## Tech Stack

- **Frontend (`./app/web`):** Next.js 15 (App Router), React 19, TypeScript, PWA manifest
- **Backend (`./app/api`):** Node.js (`>=22.5.0`), Express 5, Mongoose 8, `scrypt` + cookie/Bearer token auth
- **Database:** MongoDB (`mongodb://127.0.0.1:27017/stumped`)

## Getting Started

### 1. Prerequisites
- Node.js `>=22.5.0`
- MongoDB running locally on port `27017` (or set `MONGODB_URI` in `app/api/.env`)

### 2. Install & Seed
```bash
cd app
npm --prefix api install
npm --prefix web install
npm --prefix api run seed
```

### 3. Run in Development (Single Command)
```bash
cd app
npm run dev
```
This starts MongoDB (if needed), the Express API (`http://localhost:4000`), and the Next.js app (`http://localhost:3001`) together.

Open **http://localhost:3001**.

## Project Structure

```text
app/
├── api/          # Express 5 + Mongoose API (port 4000)
└── web/          # Next.js 15 App Router frontend (port 3001)
scripts/          # Cricsheet dataset builder
test/             # Game engine unit tests (node --test)
```

## Tests

```bash
npm test
```
