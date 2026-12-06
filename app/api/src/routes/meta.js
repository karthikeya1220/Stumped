import express from 'express';
import { dailyPuzzles, dayNumber, msUntilReset, todayIST } from '../engine/daily.js';
import { PLAYERS, RECORDS, SEASON_ROWS, TEAM_META } from '../data/index.js';
import { DailyRun, Ledger, Sweep, User } from '../models/index.js';
import {
  claimQuest,
  dailySummary,
  historyFor,
  levelFor,
  modeTotals,
  publicUser,
  questsWithProgress,
} from '../engine/progress.js';

export const metaRouter = express.Router();

metaRouter.get('/hub', async (req, res, next) => {
  try {
    const day = todayIST();
    const puzzles = dailyPuzzles(day);
    const summary = await dailySummary(req.user._id, day);
    const completedCount = Object.values(summary).filter((m) => m.finished).length;
    const sweepClaimed = Boolean(await Sweep.exists({ userId: req.user._id, day }));
    const topUsers = await User.find({ $or: [{ dp: { $gt: 0 } }, { _id: req.user._id }] })
      .sort({ dp: -1, xp: -1, streak: -1 })
      .limit(5)
      .lean();
    const topStandings = topUsers.map((u, idx) => ({
      rank: idx + 1,
      handle: u.handle,
      isGuest: Boolean(u.isGuest),
      isYou: String(u._id) === String(req.user._id),
      dp: u.dp,
      streak: u.streak,
      ...levelFor(u.xp),
    }));

    res.json({
      day,
      dayNumber: dayNumber(day),
      msUntilReset: msUntilReset(),
      user: publicUser(req.user),
      summary,
      completedCount,
      sweepClaimed,
      quests: await questsWithProgress(req.user._id, day),
      history: await historyFor(req.user._id, day, 7),
      modeTotals: await modeTotals(req.user._id),
      topStandings,
      headline: puzzles.headline,
      rosterSize: PLAYERS.length,
      teams: TEAM_META,
    });
  } catch (err) {
    next(err);
  }
});

metaRouter.post('/quests/:id/claim', async (req, res, next) => {
  try {
    const day = todayIST();
    const outcome = await claimQuest(req.user._id, day, req.params.id);
    if (!outcome.ok) return res.status(400).json({ error: outcome.error });

    const freshUser = await User.findById(req.user._id);
    res.json({
      ok: true,
      rewards: outcome.rewards,
      user: publicUser(freshUser),
      quests: await questsWithProgress(req.user._id, day),
    });
  } catch (err) {
    next(err);
  }
});

metaRouter.get('/leaderboard', async (req, res, next) => {
  try {
    const scope = req.query.scope === 'today' ? 'today' : 'all';
    const day = todayIST();
    let entries = [];

    if (scope === 'today') {
      const agg = await Ledger.aggregate([
        { $match: { day } },
        { $group: { _id: '$userId', dp: { $sum: '$dp' }, coins: { $sum: '$coins' } } },
        { $match: { dp: { $gt: 0 } } },
        { $sort: { dp: -1 } },
        { $limit: 25 },
      ]);
      const users = await User.find({ _id: { $in: agg.map((a) => a._id) } }).lean();
      const byId = new Map(users.map((u) => [String(u._id), u]));
      entries = agg
        .map((row, idx) => {
          const u = byId.get(String(row._id));
          if (!u) return null;
          return {
            rank: idx + 1,
            handle: u.handle,
            isGuest: Boolean(u.isGuest),
            isYou: String(u._id) === String(req.user._id),
            dp: row.dp,
            coins: Math.max(0, row.coins),
            xp: u.xp,
            streak: u.streak,
            ...levelFor(u.xp),
          };
        })
        .filter(Boolean);
    } else {
      const users = await User.find({ $or: [{ dp: { $gt: 0 } }, { _id: req.user._id }] })
        .sort({ dp: -1, xp: -1, streak: -1 })
        .limit(25)
        .lean();
      entries = users.map((u, idx) => ({
        rank: idx + 1,
        handle: u.handle,
        isGuest: Boolean(u.isGuest),
        isYou: String(u._id) === String(req.user._id),
        dp: u.dp,
        coins: u.coins,
        xp: u.xp,
        streak: u.streak,
        ...levelFor(u.xp),
      }));
    }

    res.json({ scope, day, entries });
  } catch (err) {
    next(err);
  }
});

metaRouter.get('/archive/seasons', (_req, res) => {
  res.json({ seasons: SEASON_ROWS, records: RECORDS });
});

metaRouter.get('/stats', async (req, res, next) => {
  try {
    const day = todayIST();
    const totals = await modeTotals(req.user._id);
    const history = await historyFor(req.user._id, day, 14);
    const wordleRows = await DailyRun.find({ userId: req.user._id, mode: 'wordle', finished: true })
      .select('moves solved')
      .lean();

    const wordleDist = [0, 0, 0, 0, 0, 0];
    for (const r of wordleRows) {
      if (r.solved && r.moves >= 1 && r.moves <= 6) wordleDist[r.moves - 1] += 1;
    }

    res.json({ user: publicUser(req.user), totals, history, wordleDist });
  } catch (err) {
    next(err);
  }
});
