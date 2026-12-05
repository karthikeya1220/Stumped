/**
 * Progression: XP levels, the DP economy, daily streaks, quests and the sweep.
 * Every mutation happens inside the caller's transaction and every reward is
 * written to the ledger, so the leaderboard can never drift from the totals.
 */
import { sql, tx } from './db.js';
import { seededRng, todayIST, yesterdayOf } from './daily.js';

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
  const progress = levelFor(user.xp);
  return {
    handle: user.handle,
    isGuest: Boolean(user.is_guest),
    xp: user.xp,
    coins: user.coins,
    dp: user.dp,
    streak: user.streak,
    bestStreak: user.best_streak,
    ...progress,
  };
}

export function findUser(userId) {
  return sql('SELECT * FROM users WHERE id = ?').get(userId) ?? null;
}

/** Credit XP / DP / coins and record the entry in the ledger. */
export function grantRewards(userId, day, source, { xp = 0, dp = 0, coins = 0, now = Date.now() } = {}) {
  if (!xp && !dp && !coins) return;
  sql(
    `UPDATE users
        SET xp = xp + ?, dp = dp + ?, coins = coins + ?, updated_at = ?
      WHERE id = ?`,
  ).run(xp, dp, coins, now, userId);
  sql(
    `INSERT INTO ledger (user_id, day, source, dp, coins, xp, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(userId, day, source, dp, coins, xp, now);
}

/** Atomically deduct coins inside a caller transaction, returning ok/error. */
export function spendCoins(userId, day, source, amount, now = Date.now()) {
  const user = findUser(userId);
  if (!user || user.coins < amount) {
    return { ok: false, error: `Need ${amount} CR — play more modes or claim quests to earn coins.` };
  }
  sql('UPDATE users SET coins = coins - ?, updated_at = ? WHERE id = ?').run(amount, now, userId);
  sql(
    `INSERT INTO ledger (user_id, day, source, dp, coins, xp, created_at)
     VALUES (?, ?, ?, 0, ?, 0, ?)`,
  ).run(userId, day, source, -amount, now);
  return { ok: true };
}

/** Extend the daily streak when a player finishes their first mode of the day. */
export function noteDailyCompletion(userId, day, now = Date.now()) {
  const user = findUser(userId);
  if (!user) return { streak: 0, extended: false };
  if (user.last_streak_day === day) return { streak: user.streak, extended: false };

  const streak = user.last_streak_day === yesterdayOf(day) ? user.streak + 1 : 1;
  const best = Math.max(user.best_streak, streak);
  sql('UPDATE users SET streak = ?, best_streak = ?, last_streak_day = ?, updated_at = ? WHERE id = ?').run(
    streak,
    best,
    day,
    now,
    userId,
  );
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
    desc: "Decode a Franchise Path timeline",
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

export function bumpQuests(userId, day, metric, amount = 1, now = Date.now()) {
  const defs = questsFor(day).filter((quest) => quest.metric === metric);
  if (!defs.length) return;
  for (const quest of defs) {
    const row = sql(
      'SELECT progress FROM challenge_progress WHERE user_id = ? AND day = ? AND challenge_id = ?',
    ).get(userId, day, quest.id);
    const progress = Math.min(quest.target, (row?.progress ?? 0) + amount);
    sql(
      `INSERT INTO challenge_progress (user_id, day, challenge_id, progress, claimed)
       VALUES (?, ?, ?, ?, 0)
       ON CONFLICT (user_id, day, challenge_id) DO UPDATE SET progress = excluded.progress`,
    ).run(userId, day, quest.id, progress);
  }
}

export function questsWithProgress(userId, day) {
  const rows = new Map(
    sql('SELECT challenge_id, progress, claimed FROM challenge_progress WHERE user_id = ? AND day = ?')
      .all(userId, day)
      .map((row) => [row.challenge_id, row]),
  );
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

export function claimQuest(userId, day, questId) {
  const quest = questsFor(day).find((item) => item.id === questId);
  if (!quest) return { ok: false, error: 'That quest is not active today.' };

  return tx(() => {
    const row = sql(
      'SELECT progress, claimed FROM challenge_progress WHERE user_id = ? AND day = ? AND challenge_id = ?',
    ).get(userId, day, quest.id);
    if (!row || row.claimed) return { ok: false, error: 'That reward has already been claimed.' };
    if (row.progress < quest.target) return { ok: false, error: 'Not finished yet — keep going.' };

    sql('UPDATE challenge_progress SET claimed = 1 WHERE user_id = ? AND day = ? AND challenge_id = ?').run(
      userId,
      day,
      quest.id,
    );
    grantRewards(userId, day, `quest:${quest.id}`, { xp: quest.xp, dp: quest.dp, coins: quest.coins });
    return { ok: true, rewards: { dp: quest.dp, coins: quest.coins, xp: quest.xp } };
  });
}

// ---------------------------------------------------------------------------
// Completing a daily mode
// ---------------------------------------------------------------------------
/**
 * Called exactly once per mode completion, after the run row is marked
 * finished. Handles the streak, quest metrics and the four-mode sweep bonus.
 */
export function recordModeCompletion(userId, day, mode, now = Date.now()) {
  noteDailyCompletion(userId, day, now);
  bumpQuests(userId, day, 'modes_completed', 1, now);

  const finished = sql(
    'SELECT COUNT(*) AS count FROM daily_runs WHERE user_id = ? AND day = ? AND finished = 1',
  ).get(userId, day).count;

  if (finished >= MODES.length) {
    const prior = sql('SELECT 1 AS hit FROM sweeps WHERE user_id = ? AND day = ?').get(userId, day);
    if (!prior) {
      sql('INSERT INTO sweeps (user_id, day, claimed_at) VALUES (?, ?, ?)').run(userId, day, now);
      grantRewards(userId, day, 'daily-sweep', { xp: 250, dp: 500, coins: 150, now });
      return { sweep: true };
    }
  }
  return { sweep: false };
}

export function dailySummary(userId, day) {
  const rows = sql('SELECT mode, state, score, solved, finished FROM daily_runs WHERE user_id = ? AND day = ?').all(
    userId,
    day,
  );
  const modes = {};
  for (const mode of MODES) {
    const row = rows.find((item) => item.mode === mode);
    const state = row ? JSON.parse(row.state) : null;
    modes[mode] = {
      started: Boolean(row),
      finished: Boolean(row?.finished),
      solved: Boolean(row?.solved),
      status: state?.status ?? 'unplayed',
      score: row?.score ?? 0,
    };
  }
  return modes;
}

export function historyFor(userId, day, days = 7) {
  const startDay = new Date(Date.parse(`${day}T00:00:00Z`) - (days - 1) * 86400000).toISOString().slice(0, 10);
  const rows = sql(
    'SELECT day, mode, finished FROM daily_runs WHERE user_id = ? AND day >= ? AND day <= ? ORDER BY day',
  ).all(userId, startDay, day);
  const byDay = new Map();
  for (const row of rows) {
    if (!byDay.has(row.day)) byDay.set(row.day, new Set());
    if (row.finished) byDay.get(row.day).add(row.mode);
  }
  const out = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const date = new Date(Date.parse(`${day}T00:00:00Z`) - i * 86400000).toISOString().slice(0, 10);
    out.push({ day: date, completed: byDay.get(date)?.size ?? 0 });
  }
  return out;
}

export function modeTotals(userId) {
  return sql(
    `SELECT mode,
            COUNT(*) AS played,
            SUM(finished) AS finished,
            SUM(solved) AS solved,
            MAX(score) AS best
       FROM daily_runs
      WHERE user_id = ?
      GROUP BY mode`,
  ).all(userId);
}
