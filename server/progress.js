/**
 * Progression: XP levels, the DP economy, daily streaks, quests and the sweep.
 * Every reward is written to the ledger so the leaderboard stays consistent.
 */
import { seededRng, yesterdayOf } from './daily.js';
import { DailyRun, Ledger, QuestProgress, Sweep, User } from './models/index.js';

export const MODES = ['wordle', 'grid', 'path', 'trivia'];

const LEVEL_STEPS = [0, 250, 600, 1100, 1750, 2600, 3700, 5000, 6500, 8200, 10000];
const LEVEL_TITLES = [
  'Net Bowler',
  'Uncapped Prospect',
  'Impact Sub',
  'Powerplay Pro',
  'Death-Over Specialist',
  'Orange Cap Contender',
  'Purple Cap Pursuer',
  'Match Winner',
  'IPL Hall of Famer',
  'Dugout Legend',
];

export function levelFor(xp) {
  let index = 0;
  for (let i = 0; i < LEVEL_STEPS.length; i += 1) {
    if (xp >= LEVEL_STEPS[i]) index = i;
  }
  const level = index + 1;
  const floor = LEVEL_STEPS[index];
  const ceiling = LEVEL_STEPS[index + 1] ?? floor + 2500;
  return {
    level,
    title: LEVEL_TITLES[Math.min(index, LEVEL_TITLES.length - 1)],
    xpIntoLevel: xp - floor,
    xpForLevel: ceiling - floor,
    nextLevelAt: ceiling,
    maxLevel: index === LEVEL_STEPS.length - 1,
  };
}

export function publicUser(user) {
  const progress = levelFor(user.xp ?? 0);
  return {
    handle: user.handle,
    isGuest: Boolean(user.isGuest),
    xp: user.xp ?? 0,
    coins: user.coins ?? 0,
    dp: user.dp ?? 0,
    streak: user.streak ?? 0,
    bestStreak: user.bestStreak ?? 0,
    ...progress,
  };
}

export async function findUser(userId) {
  return User.findById(userId).lean();
}

/** Credit XP / DP / coins and record the entry in the ledger. */
export async function grantRewards(userId, day, source, { xp = 0, dp = 0, coins = 0 } = {}) {
  if (!xp && !dp && !coins) return;
  await Promise.all([
    User.updateOne({ _id: userId }, { $inc: { xp, dp, coins } }),
    Ledger.create({ userId, day, source, dp, coins, xp }),
  ]);
}

/** Atomically deduct coins, returning ok/error. */
export async function spendCoins(userId, day, source, amount) {
  const updated = await User.findOneAndUpdate(
    { _id: userId, coins: { $gte: amount } },
    { $inc: { coins: -amount } },
    { new: true },
  ).lean();
  if (!updated) {
    return { ok: false, error: `Need ${amount} CR — play more modes or claim quests to earn coins.` };
  }
  await Ledger.create({ userId, day, source, dp: 0, coins: -amount, xp: 0 });
  return { ok: true };
}

/** Extend the daily streak when a player finishes their first mode of the day. */
export async function noteDailyCompletion(userId, day) {
  const user = await findUser(userId);
  if (!user) return { streak: 0, extended: false };
  if (user.lastStreakDay === day) return { streak: user.streak, extended: false };

  const streak = user.lastStreakDay === yesterdayOf(day) ? user.streak + 1 : 1;
  const bestStreak = Math.max(user.bestStreak ?? 0, streak);
  await User.updateOne({ _id: userId }, { $set: { streak, bestStreak, lastStreakDay: day } });
  return { streak, extended: true };
}

// ---------------------------------------------------------------------------
// Daily quests
// ---------------------------------------------------------------------------
export const QUEST_TEMPLATES = [
  {
    id: 'quiz',
    title: 'Dugout Quiz',
    desc: "Finish today's 10-question IPL trivia",
    target: 1,
    metric: 'trivia_finished',
    dp: 120,
    coins: 40,
    xp: 100,
  },
  {
    id: 'grid_runs',
    title: 'Boundary Hunter',
    desc: 'Fill 3 correct cells in the 3×3 grid',
    target: 3,
    metric: 'grid_filled',
    dp: 90,
    coins: 30,
    xp: 60,
  },
  {
    id: 'grid_immaculate',
    title: 'Immaculate Grid',
    desc: 'Complete all nine grid cells',
    target: 1,
    metric: 'grid_solved',
    dp: 200,
    coins: 75,
    xp: 180,
  },
  {
    id: 'wordle',
    title: 'Mystery Scout',
    desc: "Solve today's player Wordle",
    target: 1,
    metric: 'wordle_solved',
    dp: 150,
    coins: 50,
    xp: 120,
  },
  {
    id: 'wordle_fast',
    title: 'Powerplay Pro',
    desc: "Solve today's Wordle in 3 guesses or fewer",
    target: 1,
    metric: 'wordle_under3',
    dp: 180,
    coins: 60,
    xp: 140,
  },
  {
    id: 'path',
    title: 'Franchise Historian',
    desc: 'Decode a Franchise Path timeline',
    target: 1,
    metric: 'path_solved',
    dp: 150,
    coins: 50,
    xp: 120,
  },
  {
    id: 'dynasty',
    title: 'Dynasty Builder',
    desc: 'Win an IPL title in Title Run',
    target: 1,
    metric: 'title_won',
    dp: 200,
    coins: 75,
    xp: 160,
  },
  {
    id: 'sweep',
    title: 'Daily Sweep',
    desc: 'Complete all four daily modes',
    target: 4,
    metric: 'modes_completed',
    dp: 250,
    coins: 100,
    xp: 220,
  },
];

const questCache = new Map();

/** Three deterministic quests per IST day, identical for every player. */
export function questsFor(day) {
  if (questCache.has(day)) return questCache.get(day);
  const rng = seededRng(`quests:${day}`);
  const pool = [...QUEST_TEMPLATES];
  const picked = [];
  while (picked.length < 3 && pool.length) {
    picked.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  }
  picked.sort((a, b) => a.id.localeCompare(b.id));
  questCache.set(day, picked);
  return picked;
}

export async function bumpQuests(userId, day, metric, amount = 1) {
  const defs = questsFor(day).filter((quest) => quest.metric === metric);
  if (!defs.length) return;
  for (const quest of defs) {
    const row = await QuestProgress.findOne({ userId, day, challengeId: quest.id }).lean();
    const progress = Math.min(quest.target, (row?.progress ?? 0) + amount);
    await QuestProgress.updateOne(
      { userId, day, challengeId: quest.id },
      { $set: { progress }, $setOnInsert: { claimed: false } },
      { upsert: true },
    );
  }
}

export async function questsWithProgress(userId, day) {
  const list = await QuestProgress.find({ userId, day }).lean();
  const rows = new Map(list.map((row) => [row.challengeId, row]));
  return questsFor(day).map((quest) => {
    const row = rows.get(quest.id);
    const progress = Math.min(quest.target, row?.progress ?? 0);
    return {
      id: quest.id,
      title: quest.title,
      desc: quest.desc,
      target: quest.target,
      progress,
      ready: progress >= quest.target,
      claimed: Boolean(row?.claimed),
      rewards: { dp: quest.dp, coins: quest.coins, xp: quest.xp },
    };
  });
}

export async function claimQuest(userId, day, questId) {
  const quest = questsFor(day).find((item) => item.id === questId);
  if (!quest) return { ok: false, error: 'That quest is not active today.' };

  const claimedDoc = await QuestProgress.findOneAndUpdate(
    { userId, day, challengeId: quest.id, claimed: false, progress: { $gte: quest.target } },
    { $set: { claimed: true } },
    { new: true },
  ).lean();

  if (!claimedDoc) {
    const existing = await QuestProgress.findOne({ userId, day, challengeId: quest.id }).lean();
    if (existing?.claimed) return { ok: false, error: 'That reward has already been claimed.' };
    return { ok: false, error: 'Not finished yet — keep going.' };
  }

  await grantRewards(userId, day, `quest:${quest.id}`, { xp: quest.xp, dp: quest.dp, coins: quest.coins });
  return { ok: true, rewards: { dp: quest.dp, coins: quest.coins, xp: quest.xp } };
}

// ---------------------------------------------------------------------------
// Completing a daily mode
// ---------------------------------------------------------------------------
/**
 * Called exactly once per mode completion, after the run row is marked
 * finished. Handles the streak, quest metrics and the four-mode sweep bonus.
 */
export async function recordModeCompletion(userId, day, _mode) {
  await noteDailyCompletion(userId, day);
  await bumpQuests(userId, day, 'modes_completed', 1);

  const finished = await DailyRun.countDocuments({ userId, day, finished: true });
  if (finished >= MODES.length) {
    const res = await Sweep.updateOne(
      { userId, day },
      { $setOnInsert: { userId, day, claimedAt: new Date() } },
      { upsert: true },
    );
    if (res.upsertedCount > 0) {
      await grantRewards(userId, day, 'daily-sweep', { xp: 250, dp: 500, coins: 150 });
      return { sweep: true };
    }
  }
  return { sweep: false };
}

export async function dailySummary(userId, day) {
  const rows = await DailyRun.find({ userId, day }).lean();
  const modes = {};
  for (const mode of MODES) {
    const row = rows.find((item) => item.mode === mode);
    modes[mode] = {
      started: Boolean(row),
      finished: Boolean(row?.finished),
      solved: Boolean(row?.solved),
      status: row?.state?.status ?? 'unplayed',
      score: row?.score ?? 0,
    };
  }
  return modes;
}

export async function historyFor(userId, day, days = 7) {
  const startDay = new Date(Date.parse(`${day}T00:00:00Z`) - (days - 1) * 86400000).toISOString().slice(0, 10);
  const rows = await DailyRun.find(
    { userId, day: { $gte: startDay, $lte: day }, finished: true },
    { day: 1, mode: 1 },
  )
    .sort({ day: 1 })
    .lean();

  const byDay = new Map();
  for (const row of rows) {
    if (!byDay.has(row.day)) byDay.set(row.day, new Set());
    byDay.get(row.day).add(row.mode);
  }
  const out = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const date = new Date(Date.parse(`${day}T00:00:00Z`) - i * 86400000).toISOString().slice(0, 10);
    out.push({ day: date, completed: byDay.get(date)?.size ?? 0 });
  }
  return out;
}

export async function modeTotals(userId) {
  const rows = await DailyRun.aggregate([
    { $match: { userId } },
    {
      $group: {
        _id: '$mode',
        played: { $sum: 1 },
        finished: { $sum: { $cond: ['$finished', 1, 0] } },
        solved: { $sum: { $cond: ['$solved', 1, 0] } },
        best: { $max: '$score' },
      },
    },
    {
      $project: {
        _id: 0,
        mode: '$_id',
        played: 1,
        finished: 1,
        solved: 1,
        best: 1,
      },
    },
  ]);
  return rows;
}
