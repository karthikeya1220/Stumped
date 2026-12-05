import express from 'express';
import { dailyPuzzles, dayNumber, msUntilReset, todayIST } from '../daily.js';
import { PLAYERS, RECORDS, SEASON_ROWS, TEAM_META } from '../data/index.js';
import { sql } from '../db.js';
import { fail } from '../http.js';
import {
  claimQuest,
  dailySummary,
  historyFor,
  levelFor,
  modeTotals,
  publicUser,
  questsWithProgress,
} from '../progress.js';

export const metaRouter = express.Router();

metaRouter.get('/hub', (req, res) => {
  const day = todayIST();
  const puzzles = dailyPuzzles(day);
  const summary = dailySummary(req.user.id, day);
  const completedCount = Object.values(summary).filter((m) => m.finished).length;
  const sweepClaimed = Boolean(
    sql('SELECT 1 AS hit FROM sweeps WHERE user_id = ? AND day = ?').get(req.user.id, day),
  );

  res.json({
    day,
    dayNumber: dayNumber(day),
    msUntilReset: msUntilReset(),
    user: publicUser(req.user),
    summary,
    completedCount,
    sweepClaimed,
    quests: questsWithProgress(req.user.id, day),
    history: historyFor(req.user.id, day, 7),
    modeTotals: modeTotals(req.user.id),
    headline: puzzles.headline,
    rosterSize: PLAYERS.length,
    teams: TEAM_META,
  });
});

metaRouter.post('/quests/:id/claim', (req, res) => {
  const day = todayIST();
  const outcome = claimQuest(req.user.id, day, req.params.id);
  if (!outcome.ok) return fail(res, 400, outcome.error);

  const freshUser = sql('SELECT * FROM users WHERE id = ?').get(req.user.id);
  res.json({
    ok: true,
    rewards: outcome.rewards,
    user: publicUser(freshUser),
    quests: questsWithProgress(req.user.id, day),
  });
});

metaRouter.get('/leaderboard', (req, res) => {
  const scope = req.query.scope === 'today' ? 'today' : 'all';
  const day = todayIST();

  let rows;
  if (scope === 'today') {
    rows = sql(
      `SELECT u.id, u.handle, u.is_guest, u.xp, u.streak,
              COALESCE(SUM(l.dp), 0) AS dp,
              COALESCE(SUM(l.coins), 0) AS coins
         FROM users u
         JOIN ledger l ON l.user_id = u.id AND l.day = ?
        GROUP BY u.id
        HAVING dp > 0
        ORDER BY dp DESC, u.xp DESC
        LIMIT 25`,
    ).all(day);
  } else {
    rows = sql(
      `SELECT id, handle, is_guest, xp, dp, coins, streak
         FROM users
        WHERE dp > 0 OR id = ?
        ORDER BY dp DESC, xp DESC, streak DESC
        LIMIT 25`,
    ).all(req.user.id);
  }

  const entries = rows.map((row, index) => ({
    rank: index + 1,
    handle: row.handle,
    isGuest: Boolean(row.is_guest),
    isYou: row.id === req.user.id,
    dp: row.dp,
    coins: row.coins,
    xp: row.xp,
    streak: row.streak,
    ...levelFor(row.xp),
  }));

  res.json({ scope, day, entries });
});

metaRouter.get('/archive/seasons', (_req, res) => {
  res.json({ seasons: SEASON_ROWS, records: RECORDS });
});

metaRouter.get('/stats', (req, res) => {
  const day = todayIST();
  const totals = modeTotals(req.user.id);
  const history = historyFor(req.user.id, day, 14);
  const wordleRows = sql(
    `SELECT moves, solved FROM daily_runs WHERE user_id = ? AND mode = 'wordle' AND finished = 1`,
  ).all(req.user.id);

  const wordleDist = [0, 0, 0, 0, 0, 0];
  for (const r of wordleRows) {
    if (r.solved && r.moves >= 1 && r.moves <= 6) {
      wordleDist[r.moves - 1] += 1;
    }
  }

  res.json({
    user: publicUser(req.user),
    totals,
    history,
    wordleDist,
  });
});
