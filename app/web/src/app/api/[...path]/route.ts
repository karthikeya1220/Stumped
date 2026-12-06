import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';
import { ensureBackendReady } from '@/server/bootstrap';
import {
  applyCookies,
  createGuest,
  endSession,
  hashPassword,
  resolveSession,
  startSession,
  verifyPassword,
} from '@/server/session';
import { PLAYER_BY_ID, PLAYERS, RECORDS, SEASON_ROWS, TEAM_META, TRIVIA, searchPlayers } from '@/server/data/index.js';
import { SOLVABLE_BOARDS } from '@/server/data/grid-boards.js';
import { dailyPuzzles, dayNumber, msUntilReset, todayIST } from '@/server/engine/daily.js';
import { loadRun, saveRun } from '@/server/engine/runs.js';
import {
  bumpQuests,
  claimQuest,
  dailySummary,
  grantRewards,
  historyFor,
  levelFor,
  modeTotals,
  publicUser,
  questsWithProgress,
  recordModeCompletion,
  spendCoins,
} from '@/server/engine/progress.js';
import { MAX_GUESSES, newWordleRun, submitWordleGuess } from '@/server/engine/wordle.js';
import { STARTING_LIVES, gridFilled, newGridRun, revealGrid, submitGridCell } from '@/server/engine/grid.js';
import { MAX_MISSES, newPathRun, submitPathGuess } from '@/server/engine/path.js';
import { newTriviaRun, submitTriviaAnswer } from '@/server/engine/trivia.js';
import {
  MAX_REROLLS,
  assignSlot,
  newTitleRun,
  setCaptainSlot,
  simulateSeason,
  spinReel,
  titleRunPayload,
} from '@/server/engine/titlerun.js';
import { DailyRun, GridPick, Ledger, QuestProgress, Sweep, TitleRun, User } from '@/server/models/index.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const HANDLE_RE = /^[a-zA-Z0-9_]{3,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const int = (v: unknown) => (Number.isInteger(v) ? (v as number) : null);

const publicPlayer = (p: any) =>
  p
    ? {
        id: p.id,
        name: p.name,
        flag: p.flag,
        country: p.country,
        role: p.role,
        team: p.currentTeam,
        teams: p.teams,
        debut: p.debut,
        titles: p.titles,
        runs: p.runs,
        wickets: p.wickets,
        matches: p.matches,
        captain: p.captain,
      }
    : null;

function pickRandomExcluding<T>(list: T[], excludeFn: (item: T) => boolean): T {
  const pool = list.filter((item) => !excludeFn(item));
  const source = pool.length ? pool : list;
  return source[crypto.randomInt(0, source.length)];
}

function shuffleRandom<T>(list: T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildRandomTriviaRound() {
  return shuffleRandom(TRIVIA)
    .slice(0, 10)
    .map((q: any) => {
      const options = shuffleRandom(q.options);
      return { id: q.id, q: q.q, category: q.category, options, answerIndex: options.indexOf(q.answer), exp: q.exp };
    });
}

async function envelope(userId: unknown, day: string, state: unknown, extra: Record<string, unknown> = {}) {
  const user = await User.findById(userId);
  return {
    state,
    user: publicUser(user),
    quests: await questsWithProgress(userId, day),
    msUntilReset: msUntilReset(),
    ...extra,
  };
}

function modeFinishedNotice(mode: string, round = 1) {
  if (round > 1) return 'Practice round complete — play another anytime.';
  const labels: Record<string, string> = { wordle: 'Wordle', grid: 'Grid', path: 'Franchise Path', trivia: 'Trivia' };
  return `${labels[mode] ?? mode} logged for today's sweep.`;
}

function wordlePayload(run: any, target: any, day: string) {
  return {
    mode: 'wordle',
    day,
    round: run.round ?? 1,
    status: run.status,
    maxGuesses: MAX_GUESSES,
    attemptsLeft: Math.max(0, MAX_GUESSES - run.guesses.length),
    guesses: run.guesses.map((g: any) => ({ player: publicPlayer(PLAYER_BY_ID.get(g.playerId)), clue: g.clue })),
    hints: run.hints ?? [],
    target: run.status === 'playing' ? null : publicPlayer(target),
  };
}

async function gridPayload(run: any, board: any, day: string) {
  const boardIndex = run.boardIndex ?? board.index;
  const picks = await GridPick.find({ boardIndex }).lean();
  const totalsByCell = new Map<number, number>();
  const mineByKey = new Map<string, number>();
  for (const p of picks as any[]) {
    totalsByCell.set(p.cellIndex, (totalsByCell.get(p.cellIndex) ?? 0) + p.picks);
    mineByKey.set(`${p.cellIndex}:${p.playerId}`, p.picks);
  }

  const cells = run.cells.map((cell: any, idx: number) => {
    if (!cell) return null;
    let rarity: number | null = null;
    if (!cell.auto) {
      const total = totalsByCell.get(idx) ?? 0;
      const mine = mineByKey.get(`${idx}:${cell.playerId}`) ?? 0;
      if (total > 0) rarity = Math.max(1, Math.round((mine / total) * 100));
    }
    return { player: publicPlayer(PLAYER_BY_ID.get(cell.playerId)), auto: Boolean(cell.auto), rarity };
  });

  const rarities = cells.filter((c: any) => c && typeof c.rarity === 'number').map((c: any) => c.rarity);
  const immaculateScore = rarities.length ? Math.round(rarities.reduce((s: number, r: number) => s + r, 0) / rarities.length) : null;

  return {
    mode: 'grid',
    day,
    round: run.round ?? 1,
    status: run.status,
    rows: board.rows.map((r: any) => r.label),
    cols: board.cols.map((c: any) => c.label),
    cells,
    lives: run.lives,
    maxLives: STARTING_LIVES,
    filled: gridFilled(run),
    immaculateScore,
  };
}

function pathPayload(run: any, target: any, day: string) {
  const ended = run.status !== 'playing';
  return {
    mode: 'path',
    day,
    round: run.round ?? 1,
    status: run.status,
    maxMisses: MAX_MISSES,
    misses: run.misses,
    stints: target.path.slice(0, run.revealed),
    hidden: Math.max(0, target.path.length - run.revealed),
    target: ended ? publicPlayer(target) : null,
    clue: run.misses.length >= 2 ? { country: target.country, role: target.role, flag: target.flag } : null,
  };
}

function triviaPayload(run: any, questions: any[], day: string) {
  return {
    mode: 'trivia',
    day,
    round: run.round ?? 1,
    status: run.status,
    questions: questions.map((q) => ({ id: q.id, q: q.q, category: q.category, options: q.options })),
    answers: run.answers,
    index: run.answers.length,
    score: run.score,
    streak: run.streak,
    bestStreak: run.bestStreak,
    total: questions.length,
  };
}

async function loadTitleRun(userId: unknown) {
  const row = (await TitleRun.findOne({ userId }).lean()) as any;
  if (!row) return null;
  const parsed = row.state;
  const validShape =
    Array.isArray(parsed?.slots) &&
    parsed.slots.length === 11 &&
    (parsed.current === null || Array.isArray(parsed.current?.candidates));
  if (!validShape) return { run: newTitleRun(), day: row.day };
  return { run: parsed, day: row.day };
}

async function saveTitleRun(userId: unknown, run: any, day: string | null) {
  await TitleRun.updateOne({ userId }, { $set: { state: run, day, awarded: true } }, { upsert: true });
}

async function titleEnvelope(userId: unknown, run: any, day: string, extra: Record<string, unknown> = {}) {
  const user = await User.findById(userId);
  return {
    state: titleRunPayload(run),
    user: publicUser(user),
    quests: await questsWithProgress(userId, day),
    ...extra,
  };
}

async function handleRequest(req: NextRequest, segments: string[]) {
  await ensureBackendReady();
  const route = '/' + segments.join('/');

  if (req.method === 'GET' && route === '/health') {
    return NextResponse.json({
      ok: true,
      brand: 'STUMPED',
      db: mongoose.connection.readyState === 1,
      time: Date.now(),
    });
  }

  const { user, cookiesOut } = await resolveSession(req);
  const reply = (data: unknown, status = 200) => applyCookies(NextResponse.json(data, { status }), cookiesOut);
  const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};

  // --- Auth ---
  if (req.method === 'GET' && route === '/auth/me') {
    return reply({ user: publicUser(user) });
  }

  if (req.method === 'POST' && route === '/auth/register') {
    const handle = String(body?.handle ?? '').trim();
    const email = String(body?.email ?? '').trim().toLowerCase();
    const password = String(body?.password ?? '');
    if (!HANDLE_RE.test(handle)) return reply({ error: 'Handle must be 3–20 characters (letters, numbers, underscores).' }, 400);
    if (!EMAIL_RE.test(email)) return reply({ error: 'Enter a valid email address.' }, 400);
    if (password.length < 6) return reply({ error: 'Password must be at least 6 characters.' }, 400);

    const handleTaken = await User.findOne({ handleKey: handle.toLowerCase(), _id: { $ne: user.isGuest ? user._id : null } });
    if (handleTaken) return reply({ error: 'That handle is already taken.' }, 409);
    const emailTaken = await User.findOne({ email });
    if (emailTaken) return reply({ error: 'An account with that email already exists.' }, 409);

    const passwordHash = hashPassword(password);
    const saved = user.isGuest
      ? await User.findByIdAndUpdate(
          user._id,
          { $set: { handle, handleKey: handle.toLowerCase(), email, passwordHash, isGuest: false } },
          { new: true },
        )
      : await User.create({ handle, handleKey: handle.toLowerCase(), email, passwordHash, isGuest: false });

    const token = await startSession(cookiesOut, saved._id);
    return reply({ user: publicUser(saved), token });
  }

  if (req.method === 'POST' && route === '/auth/login') {
    const email = String(body?.email ?? '').trim().toLowerCase();
    const password = String(body?.password ?? '');
    if (!email || !password) return reply({ error: 'Enter your email and password.' }, 400);

    const account = await User.findOne({ email });
    if (!account || !verifyPassword(password, account.passwordHash)) {
      return reply({ error: 'Invalid email or password.' }, 401);
    }

    if (user.isGuest && String(user._id) !== String(account._id)) {
      const guestId = user._id;
      for (const r of (await DailyRun.find({ userId: guestId }).lean()) as any[]) {
        await DailyRun.updateOne(
          { userId: account._id, day: r.day, mode: r.mode },
          { $setOnInsert: { state: r.state, score: r.score, moves: r.moves, solved: r.solved, finished: r.finished } },
          { upsert: true },
        );
      }
      for (const s of (await Sweep.find({ userId: guestId }).lean()) as any[]) {
        await Sweep.updateOne({ userId: account._id, day: s.day }, { $setOnInsert: { claimedAt: s.claimedAt } }, { upsert: true });
      }
      for (const q of (await QuestProgress.find({ userId: guestId }).lean()) as any[]) {
        await QuestProgress.updateOne(
          { userId: account._id, day: q.day, challengeId: q.challengeId },
          { $setOnInsert: { progress: q.progress, claimed: q.claimed } },
          { upsert: true },
        );
      }
      const tr = (await TitleRun.findOne({ userId: guestId }).lean()) as any;
      if (tr) {
        await TitleRun.updateOne(
          { userId: account._id },
          { $setOnInsert: { state: tr.state, day: tr.day, awarded: tr.awarded } },
          { upsert: true },
        );
      }
    }

    const token = await startSession(cookiesOut, account._id);
    return reply({ user: publicUser(account), token });
  }

  if (req.method === 'POST' && route === '/auth/logout') {
    await endSession(req, cookiesOut);
    const guest = await createGuest();
    const token = await startSession(cookiesOut, guest._id);
    return reply({ user: publicUser(guest), token });
  }

  // --- Meta ---
  if (req.method === 'GET' && route === '/hub') {
    const day = todayIST();
    const puzzles = dailyPuzzles(day);
    const summary = await dailySummary(user._id, day);
    const completedCount = Object.values(summary).filter((m: any) => m.finished).length;
    const sweepClaimed = Boolean(await Sweep.exists({ userId: user._id, day }));
    const topUsers = (await User.find({ $or: [{ dp: { $gt: 0 } }, { _id: user._id }] })
      .sort({ dp: -1, xp: -1, streak: -1 })
      .limit(5)
      .lean()) as any[];
    const topStandings = topUsers.map((u, idx) => ({
      rank: idx + 1,
      handle: u.handle,
      isGuest: Boolean(u.isGuest),
      isYou: String(u._id) === String(user._id),
      dp: u.dp,
      streak: u.streak,
      ...levelFor(u.xp),
    }));

    return reply({
      day,
      dayNumber: dayNumber(day),
      msUntilReset: msUntilReset(),
      user: publicUser(user),
      summary,
      completedCount,
      sweepClaimed,
      quests: await questsWithProgress(user._id, day),
      history: await historyFor(user._id, day, 7),
      modeTotals: await modeTotals(user._id),
      topStandings,
      headline: puzzles.headline,
      rosterSize: PLAYERS.length,
      teams: TEAM_META,
    });
  }

  if (req.method === 'POST' && segments[0] === 'quests' && segments[2] === 'claim' && segments.length === 3) {
    const day = todayIST();
    const outcome = await claimQuest(user._id, day, segments[1]);
    if (!outcome.ok) return reply({ error: outcome.error }, 400);
    const freshUser = await User.findById(user._id);
    return reply({
      ok: true,
      rewards: outcome.rewards,
      user: publicUser(freshUser),
      quests: await questsWithProgress(user._id, day),
    });
  }

  if (req.method === 'GET' && route === '/leaderboard') {
    const scope = req.nextUrl.searchParams.get('scope') === 'today' ? 'today' : 'all';
    const day = todayIST();
    let entries: any[] = [];
    if (scope === 'today') {
      const agg = await Ledger.aggregate([
        { $match: { day } },
        { $group: { _id: '$userId', dp: { $sum: '$dp' }, coins: { $sum: '$coins' } } },
        { $match: { dp: { $gt: 0 } } },
        { $sort: { dp: -1 } },
        { $limit: 25 },
      ]);
      const users = (await User.find({ _id: { $in: agg.map((a) => a._id) } }).lean()) as any[];
      const byId = new Map(users.map((u) => [String(u._id), u]));
      entries = agg
        .map((row, idx) => {
          const u = byId.get(String(row._id));
          if (!u) return null;
          return {
            rank: idx + 1,
            handle: u.handle,
            isGuest: Boolean(u.isGuest),
            isYou: String(u._id) === String(user._id),
            dp: row.dp,
            coins: Math.max(0, row.coins),
            xp: u.xp,
            streak: u.streak,
            ...levelFor(u.xp),
          };
        })
        .filter(Boolean);
    } else {
      const users = (await User.find({ $or: [{ dp: { $gt: 0 } }, { _id: user._id }] })
        .sort({ dp: -1, xp: -1, streak: -1 })
        .limit(25)
        .lean()) as any[];
      entries = users.map((u, idx) => ({
        rank: idx + 1,
        handle: u.handle,
        isGuest: Boolean(u.isGuest),
        isYou: String(u._id) === String(user._id),
        dp: u.dp,
        coins: u.coins,
        xp: u.xp,
        streak: u.streak,
        ...levelFor(u.xp),
      }));
    }
    return reply({ scope, day, entries });
  }

  if (req.method === 'GET' && route === '/archive/seasons') {
    return reply({ seasons: SEASON_ROWS, records: RECORDS });
  }

  if (req.method === 'GET' && route === '/stats') {
    const day = todayIST();
    const totals = await modeTotals(user._id);
    const history = await historyFor(user._id, day, 14);
    const wordleRows = (await DailyRun.find({ userId: user._id, mode: 'wordle', finished: true }).select('moves solved').lean()) as any[];
    const wordleDist = [0, 0, 0, 0, 0, 0];
    for (const r of wordleRows) {
      if (r.solved && r.moves >= 1 && r.moves <= 6) wordleDist[r.moves - 1] += 1;
    }
    return reply({ user: publicUser(user), totals, history, wordleDist });
  }

  // --- Players ---
  if (req.method === 'GET' && route === '/players') {
    const query = String(req.nextUrl.searchParams.get('q') ?? '').slice(0, 40);
    return reply({ players: await searchPlayers(query, 8) });
  }

  // --- Wordle ---
  if (req.method === 'GET' && route === '/daily/wordle') {
    const day = todayIST();
    const { wordle } = dailyPuzzles(day);
    let run = await loadRun(user._id, day, 'wordle');
    if (!run) {
      run = newWordleRun(wordle.target.id);
      await saveRun(user._id, day, 'wordle', run);
    }
    const target = PLAYER_BY_ID.get(run.targetId) ?? wordle.target;
    return reply(await envelope(user._id, day, wordlePayload(run, target, day)));
  }

  if (req.method === 'POST' && route === '/daily/wordle/new') {
    const day = todayIST();
    const prev = await loadRun(user._id, day, 'wordle');
    const nextTarget = pickRandomExcluding(PLAYERS as any[], (p) => p.id === prev?.targetId);
    const run = { ...newWordleRun(nextTarget.id), round: (prev?.round ?? 1) + 1 };
    await saveRun(user._id, day, 'wordle', run);
    return reply(await envelope(user._id, day, wordlePayload(run, nextTarget, day)));
  }

  if (req.method === 'POST' && route === '/daily/wordle/hint') {
    const day = todayIST();
    const { wordle } = dailyPuzzles(day);
    const run = await loadRun(user._id, day, 'wordle');
    if (!run || run.status !== 'playing') return reply({ error: 'Start or resume a Wordle round first.' }, 400);
    const target = PLAYER_BY_ID.get(run.targetId) ?? wordle.target;
    run.hints = run.hints ?? [];
    const pool = [
      { key: 'nation', label: 'Nation', value: target.country },
      { key: 'role', label: 'Role', value: target.role },
      { key: 'team', label: 'Current Team', value: target.currentTeam },
      { key: 'debut', label: 'IPL Debut', value: String(target.debut) },
      { key: 'titles', label: 'IPL Titles', value: String(target.titles) },
      { key: 'matches', label: 'IPL Matches', value: String(target.matches) },
    ].filter((item) => !run.hints.some((h: any) => h.key === item.key));
    if (!pool.length) return reply({ error: 'All scout hints already revealed for this round.' }, 400);
    const spent = await spendCoins(user._id, day, 'wordle-hint', 30);
    if (!spent.ok) return reply({ error: spent.error }, 400);
    const picked = pool[crypto.randomInt(0, pool.length)];
    run.hints.push(picked);
    await saveRun(user._id, day, 'wordle', run);
    return reply(await envelope(user._id, day, wordlePayload(run, target, day), { notice: `Scout Hint: ${picked.label} is ${picked.value} (-30 CR)` }));
  }

  if (req.method === 'POST' && route === '/daily/wordle/guess') {
    const playerId = int(body?.playerId);
    if (playerId === null) return reply({ error: 'Pick a player to guess.' }, 400);
    const day = todayIST();
    const { wordle } = dailyPuzzles(day);
    const guessPlayer = PLAYER_BY_ID.get(playerId);
    if (!guessPlayer) return reply({ error: 'Unknown player.' }, 400);
    let run = await loadRun(user._id, day, 'wordle');
    if (!run) run = newWordleRun(wordle.target.id);
    const target = PLAYER_BY_ID.get(run.targetId) ?? wordle.target;
    const isReplay = (run.round ?? 1) > 1;
    const applied = submitWordleGuess(run, guessPlayer, target);
    if (applied.error) return reply({ error: applied.error }, 400);

    let rewards: any = null;
    let sweep = false;
    if (applied.ended && !run.awarded) {
      run.awarded = true;
      rewards = isReplay
        ? applied.won
          ? { xp: 35, dp: 45, coins: 15 }
          : { xp: 10, dp: 10, coins: 0 }
        : applied.won
          ? { xp: 120, dp: 150 + (MAX_GUESSES - applied.attempts) * 25, coins: 50 + (MAX_GUESSES - applied.attempts) * 5 }
          : { xp: 30, dp: 20, coins: 5 };
      await saveRun(user._id, day, 'wordle', run);
      await grantRewards(user._id, day, isReplay ? 'wordle-replay' : 'wordle', rewards);
      if (!isReplay) {
        await bumpQuests(user._id, day, applied.won ? 'wordle_solved' : 'wordle_tried', 1);
        if (applied.won && applied.attempts <= 3) await bumpQuests(user._id, day, 'wordle_under3', 1);
        sweep = (await recordModeCompletion(user._id, day)).sweep;
      }
    } else {
      await saveRun(user._id, day, 'wordle', run);
    }
    return reply(
      await envelope(user._id, day, wordlePayload(run, target, day), {
        result: { correct: applied.won, attempts: applied.attempts, clue: applied.clue, target: applied.ended ? publicPlayer(target) : null },
        rewards,
        sweep,
        notice: run.status !== 'playing' ? modeFinishedNotice('wordle', run.round) : null,
      }),
    );
  }

  // --- Grid ---
  if (req.method === 'GET' && route === '/daily/grid') {
    const day = todayIST();
    const puzzles = dailyPuzzles(day);
    let run = await loadRun(user._id, day, 'grid');
    if (!run) {
      run = newGridRun(puzzles.grid.board);
      await saveRun(user._id, day, 'grid', run);
    }
    const board = SOLVABLE_BOARDS[run.boardIndex] ?? puzzles.grid.board;
    return reply(await envelope(user._id, day, await gridPayload(run, board, day)));
  }

  if (req.method === 'POST' && route === '/daily/grid/new') {
    const day = todayIST();
    const prev = await loadRun(user._id, day, 'grid');
    const nextBoard = pickRandomExcluding(SOLVABLE_BOARDS as any[], (b) => b.index === prev?.boardIndex);
    const run = { ...newGridRun(nextBoard), round: (prev?.round ?? 1) + 1 };
    await saveRun(user._id, day, 'grid', run);
    return reply(await envelope(user._id, day, await gridPayload(run, nextBoard, day)));
  }

  if (req.method === 'POST' && route === '/daily/grid/life') {
    const day = todayIST();
    const defaultBoard = dailyPuzzles(day).grid.board;
    const run = await loadRun(user._id, day, 'grid');
    if (!run || run.status !== 'playing') return reply({ error: 'Extra life is only available during an active grid.' }, 400);
    if (run.lives >= STARTING_LIVES) return reply({ error: 'Lives are already full.' }, 400);
    const spent = await spendCoins(user._id, day, 'grid-life', 40);
    if (!spent.ok) return reply({ error: spent.error }, 400);
    run.lives += 1;
    await saveRun(user._id, day, 'grid', run);
    const board = SOLVABLE_BOARDS[run.boardIndex] ?? defaultBoard;
    return reply(await envelope(user._id, day, await gridPayload(run, board, day), { notice: '+1 Extra Life added (-40 CR)' }));
  }

  if (req.method === 'POST' && route === '/daily/grid/cell') {
    const index = int(body?.index);
    const playerId = int(body?.playerId);
    if (index === null || playerId === null) return reply({ error: 'Pick a cell and a player.' }, 400);
    const day = todayIST();
    const puzzles = dailyPuzzles(day);
    const player = PLAYER_BY_ID.get(playerId);
    if (!player) return reply({ error: 'Unknown player.' }, 400);
    let run = await loadRun(user._id, day, 'grid');
    if (!run) run = newGridRun(puzzles.grid.board);
    const board = SOLVABLE_BOARDS[run.boardIndex] ?? puzzles.grid.board;
    const isReplay = (run.round ?? 1) > 1;
    const applied = submitGridCell(run, board, index, playerId);
    if (applied.error) return reply({ error: applied.error }, 400);

    if (applied.valid) {
      await GridPick.updateOne({ boardIndex: run.boardIndex ?? board.index, cellIndex: index, playerId }, { $inc: { picks: 1 } }, { upsert: true });
      if (!isReplay) await bumpQuests(user._id, day, 'grid_filled', 1);
    }

    const ended = run.status === 'won' || run.status === 'lost';
    let rewards: any = null;
    let sweep = false;
    await saveRun(user._id, day, 'grid', run);
    if (ended && !run.awarded) {
      run.awarded = true;
      await saveRun(user._id, day, 'grid', run);
      rewards = isReplay
        ? run.status === 'won'
          ? { xp: 50, dp: 60, coins: 20 }
          : { xp: 15, dp: 10, coins: 0 }
        : run.status === 'won'
          ? { xp: 180, dp: 220, coins: 80 }
          : { xp: 40, dp: 30, coins: 10 };
      await grantRewards(user._id, day, isReplay ? 'grid-replay' : 'grid', rewards);
      if (!isReplay) {
        if (run.status === 'won') await bumpQuests(user._id, day, 'grid_solved', 1);
        sweep = (await recordModeCompletion(user._id, day)).sweep;
      }
    }
    return reply(
      await envelope(user._id, day, await gridPayload(run, board, day), {
        result: { valid: applied.valid, lives: run.lives, player: publicPlayer(player) },
        rewards,
        sweep,
        notice: run.status !== 'playing' ? modeFinishedNotice('grid', run.round) : null,
      }),
    );
  }

  if (req.method === 'POST' && route === '/daily/grid/reveal') {
    const day = todayIST();
    const defaultBoard = dailyPuzzles(day).grid.board;
    let run = await loadRun(user._id, day, 'grid');
    if (!run) run = newGridRun(defaultBoard);
    const board = SOLVABLE_BOARDS[run.boardIndex] ?? defaultBoard;
    if (run.status === 'won' || run.status === 'revealed') {
      return reply(await envelope(user._id, day, await gridPayload(run, board, day)));
    }
    revealGrid(run, board);
    await saveRun(user._id, day, 'grid', run);
    let sweep = false;
    if (!run.awarded) {
      run.awarded = true;
      await saveRun(user._id, day, 'grid', run);
      if ((run.round ?? 1) === 1) sweep = (await recordModeCompletion(user._id, day)).sweep;
    }
    return reply(await envelope(user._id, day, await gridPayload(run, board, day), { sweep, notice: 'Answers revealed — start a new game anytime.' }));
  }

  // --- Path ---
  const pathPool = (PLAYERS as any[]).filter((p) => p.path.length >= 2);
  if (req.method === 'GET' && route === '/daily/path') {
    const day = todayIST();
    const puzzles = dailyPuzzles(day);
    let run = await loadRun(user._id, day, 'path');
    if (!run) {
      run = newPathRun(puzzles.path.target);
      await saveRun(user._id, day, 'path', run);
    }
    const target = PLAYER_BY_ID.get(run.targetId) ?? puzzles.path.target;
    return reply(await envelope(user._id, day, pathPayload(run, target, day)));
  }

  if (req.method === 'POST' && route === '/daily/path/new') {
    const day = todayIST();
    const prev = await loadRun(user._id, day, 'path');
    const nextTarget = pickRandomExcluding(pathPool, (p) => p.id === prev?.targetId);
    const run = { ...newPathRun(nextTarget), round: (prev?.round ?? 1) + 1 };
    await saveRun(user._id, day, 'path', run);
    return reply(await envelope(user._id, day, pathPayload(run, nextTarget, day)));
  }

  if (req.method === 'POST' && route === '/daily/path/guess') {
    const playerId = int(body?.playerId);
    if (playerId === null) return reply({ error: 'Pick a player.' }, 400);
    const day = todayIST();
    const defaultTarget = dailyPuzzles(day).path.target;
    const player = PLAYER_BY_ID.get(playerId);
    if (!player) return reply({ error: 'Unknown player.' }, 400);
    let run = await loadRun(user._id, day, 'path');
    if (!run) run = newPathRun(defaultTarget);
    const target = PLAYER_BY_ID.get(run.targetId) ?? defaultTarget;
    const isReplay = (run.round ?? 1) > 1;
    const applied = submitPathGuess(run, target, player);
    if (applied.error) return reply({ error: applied.error }, 400);

    let rewards: any = null;
    let sweep = false;
    await saveRun(user._id, day, 'path', run);
    if (run.status !== 'playing' && !run.awarded) {
      run.awarded = true;
      await saveRun(user._id, day, 'path', run);
      rewards = isReplay
        ? applied.correct
          ? { xp: 35, dp: 45, coins: 15 }
          : { xp: 10, dp: 10, coins: 0 }
        : applied.correct
          ? { xp: 120, dp: 160, coins: 55 }
          : { xp: 40, dp: 30, coins: 10 };
      await grantRewards(user._id, day, isReplay ? 'path-replay' : 'path', rewards);
      if (!isReplay) {
        if (applied.correct) await bumpQuests(user._id, day, 'path_solved', 1);
        sweep = (await recordModeCompletion(user._id, day)).sweep;
      }
    }
    return reply(
      await envelope(user._id, day, pathPayload(run, target, day), {
        result: { correct: applied.correct, unlocked: Boolean(applied.unlocked) },
        rewards,
        sweep,
        notice: run.status !== 'playing' ? modeFinishedNotice('path', run.round) : null,
      }),
    );
  }

  // --- Trivia ---
  if (req.method === 'GET' && route === '/daily/trivia') {
    const day = todayIST();
    const defaultQuestions = dailyPuzzles(day).trivia;
    let run = await loadRun(user._id, day, 'trivia');
    if (!run) {
      run = newTriviaRun();
      await saveRun(user._id, day, 'trivia', run);
    }
    const questions = run.questions ?? defaultQuestions;
    return reply(await envelope(user._id, day, triviaPayload(run, questions, day)));
  }

  if (req.method === 'POST' && route === '/daily/trivia/new') {
    const day = todayIST();
    const prev = await loadRun(user._id, day, 'trivia');
    const questions = buildRandomTriviaRound();
    const run = { ...newTriviaRun(), round: (prev?.round ?? 1) + 1, questions };
    await saveRun(user._id, day, 'trivia', run);
    return reply(await envelope(user._id, day, triviaPayload(run, questions, day)));
  }

  if (req.method === 'POST' && route === '/daily/trivia/answer') {
    const questionIndex = int(body?.index);
    const choice = int(body?.choice);
    if (questionIndex === null || choice === null) return reply({ error: 'Pick an answer.' }, 400);
    const day = todayIST();
    const defaultQuestions = dailyPuzzles(day).trivia;
    let run = await loadRun(user._id, day, 'trivia');
    if (!run) run = newTriviaRun();
    const questions = run.questions ?? defaultQuestions;
    const isReplay = (run.round ?? 1) > 1;
    const applied = submitTriviaAnswer(run, questions, questionIndex, choice);
    if (applied.error) return reply({ error: applied.error }, 400);

    let rewards: any = null;
    let sweep = false;
    await saveRun(user._id, day, 'trivia', run);
    if (applied.done && !run.awarded) {
      run.awarded = true;
      await saveRun(user._id, day, 'trivia', run);
      rewards = isReplay
        ? { xp: Math.round(run.score * 0.06), dp: Math.round(run.score * 0.08), coins: Math.round(run.score * 0.03) }
        : { xp: Math.round(run.score * 0.2), dp: Math.round(run.score * 0.25), coins: Math.round(run.score * 0.1) };
      await grantRewards(user._id, day, isReplay ? 'trivia-replay' : 'trivia', rewards);
      if (!isReplay) {
        await bumpQuests(user._id, day, 'trivia_finished', 1);
        sweep = (await recordModeCompletion(user._id, day)).sweep;
      }
    }
    return reply(
      await envelope(user._id, day, triviaPayload(run, questions, day), {
        result: applied,
        rewards,
        sweep,
        notice: applied.done ? modeFinishedNotice('trivia', run.round) : null,
      }),
    );
  }

  // --- Title Run ---
  if (req.method === 'GET' && route === '/titlerun') {
    const day = todayIST();
    const stored = await loadTitleRun(user._id);
    const run = stored?.run ?? newTitleRun();
    if (!stored) await saveTitleRun(user._id, run, null);
    return reply(await titleEnvelope(user._id, run, day, { maxRerolls: MAX_REROLLS }));
  }

  if (req.method === 'POST' && route === '/titlerun/spin') {
    const day = todayIST();
    const stored = await loadTitleRun(user._id);
    const run = stored?.run ?? newTitleRun();
    const applied = spinReel(run);
    if (applied.error) return reply({ error: applied.error }, 400);
    await saveTitleRun(user._id, run, stored?.day ?? null);
    return reply(await titleEnvelope(user._id, run, day, { maxRerolls: MAX_REROLLS }));
  }

  if (req.method === 'POST' && route === '/titlerun/assign') {
    const slot = int(body?.slot);
    const playerId = int(body?.playerId);
    if (slot === null) return reply({ error: 'Pick a squad slot.' }, 400);
    const day = todayIST();
    const stored = await loadTitleRun(user._id);
    const run = stored?.run ?? newTitleRun();
    const applied = assignSlot(run, slot, playerId as any);
    if (applied.error) return reply({ error: applied.error }, 400);
    await saveTitleRun(user._id, run, stored?.day ?? null);
    return reply(await titleEnvelope(user._id, run, day, { maxRerolls: MAX_REROLLS }));
  }

  if (req.method === 'POST' && route === '/titlerun/captain') {
    const slot = int(body?.slot);
    if (slot === null) return reply({ error: 'Pick a squad slot for captain.' }, 400);
    const day = todayIST();
    const stored = await loadTitleRun(user._id);
    const run = stored?.run ?? newTitleRun();
    const applied = setCaptainSlot(run, slot);
    if (applied.error) return reply({ error: applied.error }, 400);
    await saveTitleRun(user._id, run, stored?.day ?? null);
    return reply(await titleEnvelope(user._id, run, day, { maxRerolls: MAX_REROLLS }));
  }

  if (req.method === 'POST' && route === '/titlerun/boost') {
    const day = todayIST();
    const stored = await loadTitleRun(user._id);
    const run = stored?.run;
    if (!run || run.results) return reply({ error: 'Start a draft before buying extra re-rolls.' }, 400);
    const spent = await spendCoins(user._id, day, 'titlerun-reroll', 25);
    if (!spent.ok) return reply({ error: spent.error }, 400);
    run.rerolls += 3;
    await saveTitleRun(user._id, run, stored?.day ?? null);
    return reply(await titleEnvelope(user._id, run, day, { maxRerolls: MAX_REROLLS, notice: '+3 Reel Re-rolls added (-25 CR)' }));
  }

  if (req.method === 'POST' && route === '/titlerun/simulate') {
    const day = todayIST();
    const stored = await loadTitleRun(user._id);
    const run = stored?.run ?? newTitleRun();
    const applied = simulateSeason(run);
    if (applied.error) return reply({ error: applied.error }, 400);

    let rewards: any = null;
    if (stored?.day !== day) {
      rewards = run.results.wonFinal
        ? { xp: 200, dp: 300, coins: 100 }
        : run.results.qualified
          ? { xp: 120, dp: 150, coins: 50 }
          : { xp: 60, dp: 80, coins: 20 };
      await grantRewards(user._id, day, 'title-run', rewards);
      if (run.results.wonFinal) await bumpQuests(user._id, day, 'title_won', 1);
    }
    await saveTitleRun(user._id, run, day);
    return reply(
      await titleEnvelope(user._id, run, day, {
        maxRerolls: MAX_REROLLS,
        rewards,
        notice: rewards ? 'Title Run pays out once per day — draft again anytime.' : 'Season simulated — start a new draft anytime.',
      }),
    );
  }

  if (req.method === 'POST' && route === '/titlerun/reset') {
    const day = todayIST();
    const stored = await loadTitleRun(user._id);
    const run = newTitleRun();
    await saveTitleRun(user._id, run, stored?.day ?? null);
    return reply(await titleEnvelope(user._id, run, day, { maxRerolls: MAX_REROLLS }));
  }

  return reply({ error: `Unknown API route: ${route}` }, 404);
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  try {
    const { path } = await ctx.params;
    return await handleRequest(req, path);
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: 'Something went wrong in the pavilion. Try again.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  try {
    const { path } = await ctx.params;
    return await handleRequest(req, path);
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: 'Something went wrong in the pavilion. Try again.' }, { status: 500 });
  }
}
