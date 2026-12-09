import express from 'express';
import { dailyPuzzles, dayNumber, msUntilReset, todayIST } from '../daily.js';
import { PLAYERS, RECORDS, SEASON_ROWS, TEAM_META } from '../data/index.js';
import { fail } from '../http.js';
import { DailyRun, Ledger, Sweep, User } from '../models/index.js';
import {
  claimQuest,
  dailySummary,
  findUser,
  historyFor,
  levelFor,
  modeTotals,
  publicUser,
  questsWithProgress,
} from '../progress.js';

export const metaRouter = express.Router();

metaRouter.get('/hub', async (req, res) => {
  const day = todayIST();
  const puzzles = dailyPuzzles(day);
  const [summary, sweepDoc, quests, history, totals] = await Promise.all([
    dailySummary(req.user._id, day),
    Sweep.exists({ userId: req.user._id, day }),
    questsWithProgress(req.user._id, day),
    historyFor(req.user._id, day, 7),
    modeTotals(req.user._id),
  ]);
  const completedCount = Object.values(summary).filter((m) => m.finished).length;

  res.json({
    day,
    dayNumber: dayNumber(day),
    msUntilReset: msUntilReset(),
    user: publicUser(req.user),
    summary,
    completedCount,
    sweepClaimed: Boolean(sweepDoc),
    quests,
    history,
    modeTotals: totals,
    headline: puzzles.headline,
    rosterSize: PLAYERS.length,
    teams: TEAM_META,
  });
});

metaRouter.post('/quests/:id/claim', async (req, res) => {
  const day = todayIST();
  const outcome = await claimQuest(req.user._id, day, req.params.id);
  if (!outcome.ok) return fail(res, 400, outcome.error);

  const [freshUser, quests] = await Promise.all([
    findUser(req.user._id),
    questsWithProgress(req.user._id, day),
  ]);
  res.json({
    ok: true,
    rewards: outcome.rewards,
    user: publicUser(freshUser),
    quests,
  });
});

metaRouter.get('/leaderboard', async (req, res) => {
  const scope = req.query.scope === 'today' ? 'today' : 'all';
  const day = todayIST();

  let rows;
  if (scope === 'today') {
    rows = await Ledger.aggregate([
      { $match: { day } },
      {
        $group: {
          _id: '$userId',
          dp: { $sum: '$dp' },
          coins: { $sum: '$coins' },
        },
      },
      { $match: { dp: { $gt: 0 } } },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'user',
        },
      },
      { $unwind: '$user' },
      { $sort: { dp: -1, 'user.xp': -1 } },
      { $limit: 25 },
      {
        $project: {
          _id: '$user._id',
          handle: '$user.handle',
          isGuest: '$user.isGuest',
          xp: '$user.xp',
          streak: '$user.streak',
          dp: 1,
          coins: 1,
        },
      },
    ]);
  } else {
    rows = await User.find({ $or: [{ dp: { $gt: 0 } }, { _id: req.user._id }] })
      .sort({ dp: -1, xp: -1, streak: -1 })
      .limit(25)
      .lean();
  }

  const entries = rows.map((row, index) => ({
    rank: index + 1,
    handle: row.handle,
    isGuest: Boolean(row.isGuest),
    isYou: String(row._id) === String(req.user._id),
    dp: row.dp ?? 0,
    coins: row.coins ?? 0,
    xp: row.xp ?? 0,
    streak: row.streak ?? 0,
    ...levelFor(row.xp ?? 0),
  }));

  res.json({ scope, day, entries });
});

metaRouter.get('/archive/seasons', (_req, res) => {
  res.json({ seasons: SEASON_ROWS, records: RECORDS });
});

metaRouter.get('/stats', async (req, res) => {
  const day = todayIST();
  const [totals, history, wordleRows] = await Promise.all([
    modeTotals(req.user._id),
    historyFor(req.user._id, day, 14),
    DailyRun.find(
      { userId: req.user._id, mode: 'wordle', finished: true },
      { moves: 1, solved: 1 },
    ).lean(),
  ]);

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
