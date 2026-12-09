import crypto from 'node:crypto';
import express from 'express';
import { PLAYER_BY_ID, PLAYERS, TRIVIA, searchPlayers } from '../data/index.js';
import { SOLVABLE_BOARDS } from '../data/grid-boards.js';
import { dailyPuzzles, msUntilReset, todayIST } from '../engine/daily.js';
import { loadRun, saveRun } from '../engine/runs.js';
import { DailyRun, GridPick, TitleRun, User } from '../models/index.js';
import {
  bumpQuests,
  grantRewards,
  publicUser,
  questsWithProgress,
  recordModeCompletion,
  spendCoins,
} from '../engine/progress.js';
import { MAX_GUESSES, newWordleRun, submitWordleGuess } from '../engine/wordle.js';
import { STARTING_LIVES, gridFilled, newGridRun, revealGrid, submitGridCell } from '../engine/grid.js';
import { MAX_MISSES, newPathRun, submitPathGuess } from '../engine/path.js';
import { newTriviaRun, submitTriviaAnswer } from '../engine/trivia.js';
import {
  MAX_REROLLS,
  assignSlot,
  newTitleRun,
  setCaptainSlot,
  simulateSeason,
  spinReel,
  titleRunPayload,
} from '../engine/titlerun.js';

export const gameRouter = express.Router();
const MAX_GUEST_GAMES = 2;

async function checkGuestLimit(req, res, mode, isReplay = false) {
  if (!req.user?.isGuest || req.headers['x-clerk-token']) return false;
  const runs = await DailyRun.find({ userId: req.user._id }, { mode: 1, finished: 1, moves: 1 }).lean();
  const playedModes = new Set(runs.filter((r) => r.finished || r.moves > 0).map((r) => r.mode));
  if (isReplay && playedModes.size >= MAX_GUEST_GAMES) {
    res.status(403).json({
      error: `Free guest limit reached (${MAX_GUEST_GAMES} games). Sign in to keep playing.`,
      code: 'GUEST_LIMIT_REACHED',
    });
    return true;
  }
  if (!isReplay && playedModes.size >= MAX_GUEST_GAMES && !playedModes.has(mode)) {
    res.status(403).json({
      error: `Free guest limit reached (${MAX_GUEST_GAMES} games). Sign in to keep playing.`,
      code: 'GUEST_LIMIT_REACHED',
    });
    return true;
  }
  return false;
}
const PATH_POOL = PLAYERS.filter((p) => p.path.length >= 2);
const int = (v) => (Number.isInteger(v) ? v : null);

const publicPlayer = (p) =>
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

function pickRandomExcluding(list, excludeFn) {
  const pool = list.filter((item) => !excludeFn(item));
  const source = pool.length ? pool : list;
  return source[crypto.randomInt(0, source.length)];
}

function shuffleRandom(list) {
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
    .map((q) => {
      const options = shuffleRandom(q.options);
      return { id: q.id, q: q.q, category: q.category, options, answerIndex: options.indexOf(q.answer), exp: q.exp };
    });
}

async function envelope(userId, day, state, extra = {}) {
  const user = await User.findById(userId);
  return {
    state,
    user: publicUser(user),
    quests: await questsWithProgress(userId, day),
    msUntilReset: msUntilReset(),
    ...extra,
  };
}

function modeFinishedNotice(mode, round = 1) {
  if (round > 1) return 'Practice round complete — play another anytime.';
  const labels = { wordle: 'Wordle', grid: 'Grid', path: 'Franchise Path', trivia: 'Trivia' };
  return `${labels[mode] ?? mode} logged for today's sweep.`;
}

// ---------------------------------------------------------------------------
// Player search
// ---------------------------------------------------------------------------
gameRouter.get('/players', async (req, res, next) => {
  try {
    const query = String(req.query.q ?? '').slice(0, 40);
    res.json({ players: await searchPlayers(query, 8) });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Wordle
// ---------------------------------------------------------------------------
function wordlePayload(run, target, day) {
  return {
    mode: 'wordle',
    day,
    round: run.round ?? 1,
    status: run.status,
    maxGuesses: MAX_GUESSES,
    attemptsLeft: Math.max(0, MAX_GUESSES - run.guesses.length),
    guesses: run.guesses.map((g) => ({ player: publicPlayer(PLAYER_BY_ID.get(g.playerId)), clue: g.clue })),
    hints: run.hints ?? [],
    target: run.status === 'playing' ? null : publicPlayer(target),
  };
}

gameRouter.get('/daily/wordle', async (req, res, next) => {
  try {
    const day = todayIST();
    const { wordle } = dailyPuzzles(day);
    let run = await loadRun(req.user._id, day, 'wordle');
    if (!run) {
      run = newWordleRun(wordle.target.id);
      await saveRun(req.user._id, day, 'wordle', run);
    }
    const target = PLAYER_BY_ID.get(run.targetId) ?? wordle.target;
    res.json(await envelope(req.user._id, day, wordlePayload(run, target, day)));
  } catch (err) {
    next(err);
  }
});

gameRouter.post('/daily/wordle/new', async (req, res, next) => {
  try {
    if (await checkGuestLimit(req, res, 'wordle', true)) return;
    const day = todayIST();
    const prev = await loadRun(req.user._id, day, 'wordle');
    const nextTarget = pickRandomExcluding(PLAYERS, (p) => p.id === prev?.targetId);
    const run = { ...newWordleRun(nextTarget.id), round: (prev?.round ?? 1) + 1 };
    await saveRun(req.user._id, day, 'wordle', run);
    res.json(await envelope(req.user._id, day, wordlePayload(run, nextTarget, day)));
  } catch (err) {
    next(err);
  }
});

gameRouter.post('/daily/wordle/hint', async (req, res, next) => {
  try {
    const day = todayIST();
    const { wordle } = dailyPuzzles(day);
    const run = await loadRun(req.user._id, day, 'wordle');
    if (!run || run.status !== 'playing') return res.status(400).json({ error: 'Start or resume a Wordle round first.' });

    const target = PLAYER_BY_ID.get(run.targetId) ?? wordle.target;
    run.hints = run.hints ?? [];
    const pool = [
      { key: 'nation', label: 'Nation', value: target.country },
      { key: 'role', label: 'Role', value: target.role },
      { key: 'team', label: 'Current Team', value: target.currentTeam },
      { key: 'debut', label: 'IPL Debut', value: String(target.debut) },
      { key: 'titles', label: 'IPL Titles', value: String(target.titles) },
      { key: 'matches', label: 'IPL Matches', value: String(target.matches) },
    ].filter((item) => !run.hints.some((h) => h.key === item.key));

    if (!pool.length) return res.status(400).json({ error: 'All scout hints already revealed for this round.' });

    const spent = await spendCoins(req.user._id, day, 'wordle-hint', 30);
    if (!spent.ok) return res.status(400).json({ error: spent.error });

    const picked = pool[crypto.randomInt(0, pool.length)];
    run.hints.push(picked);
    await saveRun(req.user._id, day, 'wordle', run);

    res.json(
      await envelope(req.user._id, day, wordlePayload(run, target, day), {
        notice: `Scout Hint: ${picked.label} is ${picked.value} (-30 CR)`,
      }),
    );
  } catch (err) {
    next(err);
  }
});

gameRouter.post('/daily/wordle/guess', async (req, res, next) => {
  try {
    const playerId = int(req.body?.playerId);
    if (playerId === null) return res.status(400).json({ error: 'Pick a player to guess.' });

    const day = todayIST();
    const { wordle } = dailyPuzzles(day);
    const guessPlayer = PLAYER_BY_ID.get(playerId);
    if (!guessPlayer) return res.status(400).json({ error: 'Unknown player.' });

    let run = await loadRun(req.user._id, day, 'wordle');
    if (!run) run = newWordleRun(wordle.target.id);
    const target = PLAYER_BY_ID.get(run.targetId) ?? wordle.target;
    const isReplay = (run.round ?? 1) > 1;

    const applied = submitWordleGuess(run, guessPlayer, target);
    if (applied.error) return res.status(400).json({ error: applied.error });

    let rewards = null;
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
      await saveRun(req.user._id, day, 'wordle', run);
      await grantRewards(req.user._id, day, isReplay ? 'wordle-replay' : 'wordle', rewards);
      if (!isReplay) {
        await bumpQuests(req.user._id, day, applied.won ? 'wordle_solved' : 'wordle_tried', 1);
        if (applied.won && applied.attempts <= 3) await bumpQuests(req.user._id, day, 'wordle_under3', 1);
        sweep = (await recordModeCompletion(req.user._id, day)).sweep;
      }
    } else {
      await saveRun(req.user._id, day, 'wordle', run);
    }

    res.json(
      await envelope(req.user._id, day, wordlePayload(run, target, day), {
        result: { correct: applied.won, attempts: applied.attempts, clue: applied.clue, target: applied.ended ? publicPlayer(target) : null },
        rewards,
        sweep,
        notice: run.status !== 'playing' ? modeFinishedNotice('wordle', run.round) : null,
      }),
    );
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// 3×3 Grid
// ---------------------------------------------------------------------------
async function gridPayload(run, board, day) {
  const boardIndex = run.boardIndex ?? board.index;
  const picks = await GridPick.find({ boardIndex }).lean();
  const totalsByCell = new Map();
  const mineByKey = new Map();
  for (const p of picks) {
    totalsByCell.set(p.cellIndex, (totalsByCell.get(p.cellIndex) ?? 0) + p.picks);
    mineByKey.set(`${p.cellIndex}:${p.playerId}`, p.picks);
  }

  const cells = run.cells.map((cell, idx) => {
    if (!cell) return null;
    let rarity = null;
    if (!cell.auto) {
      const total = totalsByCell.get(idx) ?? 0;
      const mine = mineByKey.get(`${idx}:${cell.playerId}`) ?? 0;
      if (total > 0) rarity = Math.max(1, Math.round((mine / total) * 100));
    }
    return { player: publicPlayer(PLAYER_BY_ID.get(cell.playerId)), auto: Boolean(cell.auto), rarity };
  });

  const rarities = cells.filter((c) => c && typeof c.rarity === 'number').map((c) => c.rarity);
  const immaculateScore = rarities.length ? Math.round(rarities.reduce((s, r) => s + r, 0) / rarities.length) : null;

  return {
    mode: 'grid',
    day,
    round: run.round ?? 1,
    status: run.status,
    rows: board.rows.map((r) => r.label),
    cols: board.cols.map((c) => c.label),
    cells,
    lives: run.lives,
    maxLives: STARTING_LIVES,
    filled: gridFilled(run),
    immaculateScore,
  };
}

gameRouter.get('/daily/grid', async (req, res, next) => {
  try {
    const day = todayIST();
    const puzzles = dailyPuzzles(day);
    let run = await loadRun(req.user._id, day, 'grid');
    if (!run) {
      run = newGridRun(puzzles.grid.board);
      await saveRun(req.user._id, day, 'grid', run);
    }
    const board = SOLVABLE_BOARDS[run.boardIndex] ?? puzzles.grid.board;
    res.json(await envelope(req.user._id, day, await gridPayload(run, board, day)));
  } catch (err) {
    next(err);
  }
});

gameRouter.post('/daily/grid/new', async (req, res, next) => {
  try {
    if (await checkGuestLimit(req, res, 'grid', true)) return;
    const day = todayIST();
    const prev = await loadRun(req.user._id, day, 'grid');
    const nextBoard = pickRandomExcluding(SOLVABLE_BOARDS, (b) => b.index === prev?.boardIndex);
    const run = { ...newGridRun(nextBoard), round: (prev?.round ?? 1) + 1 };
    await saveRun(req.user._id, day, 'grid', run);
    res.json(await envelope(req.user._id, day, await gridPayload(run, nextBoard, day)));
  } catch (err) {
    next(err);
  }
});

gameRouter.post('/daily/grid/life', async (req, res, next) => {
  try {
    const day = todayIST();
    const defaultBoard = dailyPuzzles(day).grid.board;
    const run = await loadRun(req.user._id, day, 'grid');
    if (!run || run.status !== 'playing') return res.status(400).json({ error: 'Extra life is only available during an active grid.' });
    if (run.lives >= STARTING_LIVES) return res.status(400).json({ error: 'Lives are already full.' });

    const spent = await spendCoins(req.user._id, day, 'grid-life', 40);
    if (!spent.ok) return res.status(400).json({ error: spent.error });

    run.lives += 1;
    await saveRun(req.user._id, day, 'grid', run);
    const board = SOLVABLE_BOARDS[run.boardIndex] ?? defaultBoard;
    res.json(await envelope(req.user._id, day, await gridPayload(run, board, day), { notice: '+1 Extra Life added (-40 CR)' }));
  } catch (err) {
    next(err);
  }
});

gameRouter.post('/daily/grid/cell', async (req, res, next) => {
  try {
    const index = int(req.body?.index);
    const playerId = int(req.body?.playerId);
    if (index === null || playerId === null) return res.status(400).json({ error: 'Pick a cell and a player.' });

    const day = todayIST();
    const puzzles = dailyPuzzles(day);
    const player = PLAYER_BY_ID.get(playerId);
    if (!player) return res.status(400).json({ error: 'Unknown player.' });

    let run = await loadRun(req.user._id, day, 'grid');
    if (!run) run = newGridRun(puzzles.grid.board);
    const board = SOLVABLE_BOARDS[run.boardIndex] ?? puzzles.grid.board;
    const isReplay = (run.round ?? 1) > 1;

    const applied = submitGridCell(run, board, index, playerId);
    if (applied.error) return res.status(400).json({ error: applied.error });

    if (applied.valid) {
      await GridPick.updateOne(
        { boardIndex: run.boardIndex ?? board.index, cellIndex: index, playerId },
        { $inc: { picks: 1 } },
        { upsert: true },
      );
      if (!isReplay) await bumpQuests(req.user._id, day, 'grid_filled', 1);
    }

    const ended = run.status === 'won' || run.status === 'lost';
    let rewards = null;
    let sweep = false;
    await saveRun(req.user._id, day, 'grid', run);

    if (ended && !run.awarded) {
      run.awarded = true;
      await saveRun(req.user._id, day, 'grid', run);
      rewards = isReplay
        ? run.status === 'won'
          ? { xp: 50, dp: 60, coins: 20 }
          : { xp: 15, dp: 10, coins: 0 }
        : run.status === 'won'
          ? { xp: 180, dp: 220, coins: 80 }
          : { xp: 40, dp: 30, coins: 10 };
      await grantRewards(req.user._id, day, isReplay ? 'grid-replay' : 'grid', rewards);
      if (!isReplay) {
        if (run.status === 'won') await bumpQuests(req.user._id, day, 'grid_solved', 1);
        sweep = (await recordModeCompletion(req.user._id, day)).sweep;
      }
    }

    res.json(
      await envelope(req.user._id, day, await gridPayload(run, board, day), {
        result: { valid: applied.valid, lives: run.lives, player: publicPlayer(player) },
        rewards,
        sweep,
        notice: run.status !== 'playing' ? modeFinishedNotice('grid', run.round) : null,
      }),
    );
  } catch (err) {
    next(err);
  }
});

gameRouter.post('/daily/grid/reveal', async (req, res, next) => {
  try {
    const day = todayIST();
    const defaultBoard = dailyPuzzles(day).grid.board;
    let run = await loadRun(req.user._id, day, 'grid');
    if (!run) run = newGridRun(defaultBoard);
    const board = SOLVABLE_BOARDS[run.boardIndex] ?? defaultBoard;
    if (run.status === 'won' || run.status === 'revealed') {
      return res.json(await envelope(req.user._id, day, await gridPayload(run, board, day)));
    }

    revealGrid(run, board);
    await saveRun(req.user._id, day, 'grid', run);
    let sweep = false;
    if (!run.awarded) {
      run.awarded = true;
      await saveRun(req.user._id, day, 'grid', run);
      if ((run.round ?? 1) === 1) sweep = (await recordModeCompletion(req.user._id, day)).sweep;
    }

    res.json(
      await envelope(req.user._id, day, await gridPayload(run, board, day), {
        sweep,
        notice: 'Answers revealed — start a new game anytime.',
      }),
    );
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Franchise Path
// ---------------------------------------------------------------------------
function pathPayload(run, target, day) {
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

gameRouter.get('/daily/path', async (req, res, next) => {
  try {
    const day = todayIST();
    const puzzles = dailyPuzzles(day);
    let run = await loadRun(req.user._id, day, 'path');
    if (!run) {
      run = newPathRun(puzzles.path.target);
      await saveRun(req.user._id, day, 'path', run);
    }
    const target = PLAYER_BY_ID.get(run.targetId) ?? puzzles.path.target;
    res.json(await envelope(req.user._id, day, pathPayload(run, target, day)));
  } catch (err) {
    next(err);
  }
});

gameRouter.post('/daily/path/new', async (req, res, next) => {
  try {
    if (await checkGuestLimit(req, res, 'path', true)) return;
    const day = todayIST();
    const prev = await loadRun(req.user._id, day, 'path');
    const nextTarget = pickRandomExcluding(PATH_POOL, (p) => p.id === prev?.targetId);
    const run = { ...newPathRun(nextTarget), round: (prev?.round ?? 1) + 1 };
    await saveRun(req.user._id, day, 'path', run);
    res.json(await envelope(req.user._id, day, pathPayload(run, nextTarget, day)));
  } catch (err) {
    next(err);
  }
});

gameRouter.post('/daily/path/guess', async (req, res, next) => {
  try {
    const playerId = int(req.body?.playerId);
    if (playerId === null) return res.status(400).json({ error: 'Pick a player.' });

    const day = todayIST();
    const defaultTarget = dailyPuzzles(day).path.target;
    const player = PLAYER_BY_ID.get(playerId);
    if (!player) return res.status(400).json({ error: 'Unknown player.' });

    let run = await loadRun(req.user._id, day, 'path');
    if (!run) run = newPathRun(defaultTarget);
    const target = PLAYER_BY_ID.get(run.targetId) ?? defaultTarget;
    const isReplay = (run.round ?? 1) > 1;

    const applied = submitPathGuess(run, target, player);
    if (applied.error) return res.status(400).json({ error: applied.error });

    let rewards = null;
    let sweep = false;
    await saveRun(req.user._id, day, 'path', run);

    if (run.status !== 'playing' && !run.awarded) {
      run.awarded = true;
      await saveRun(req.user._id, day, 'path', run);
      rewards = isReplay
        ? applied.correct
          ? { xp: 35, dp: 45, coins: 15 }
          : { xp: 10, dp: 10, coins: 0 }
        : applied.correct
          ? { xp: 120, dp: 160, coins: 55 }
          : { xp: 40, dp: 30, coins: 10 };
      await grantRewards(req.user._id, day, isReplay ? 'path-replay' : 'path', rewards);
      if (!isReplay) {
        if (applied.correct) await bumpQuests(req.user._id, day, 'path_solved', 1);
        sweep = (await recordModeCompletion(req.user._id, day)).sweep;
      }
    }

    res.json(
      await envelope(req.user._id, day, pathPayload(run, target, day), {
        result: { correct: applied.correct, unlocked: Boolean(applied.unlocked) },
        rewards,
        sweep,
        notice: run.status !== 'playing' ? modeFinishedNotice('path', run.round) : null,
      }),
    );
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Trivia
// ---------------------------------------------------------------------------
function triviaPayload(run, questions, day) {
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

gameRouter.get('/daily/trivia', async (req, res, next) => {
  try {
    const day = todayIST();
    const defaultQuestions = dailyPuzzles(day).trivia;
    let run = await loadRun(req.user._id, day, 'trivia');
    if (!run) {
      run = newTriviaRun();
      await saveRun(req.user._id, day, 'trivia', run);
    }
    const questions = run.questions ?? defaultQuestions;
    res.json(await envelope(req.user._id, day, triviaPayload(run, questions, day)));
  } catch (err) {
    next(err);
  }
});

gameRouter.post('/daily/trivia/new', async (req, res, next) => {
  try {
    if (await checkGuestLimit(req, res, 'trivia', true)) return;
    const day = todayIST();
    const prev = await loadRun(req.user._id, day, 'trivia');
    const questions = buildRandomTriviaRound();
    const run = { ...newTriviaRun(), round: (prev?.round ?? 1) + 1, questions };
    await saveRun(req.user._id, day, 'trivia', run);
    res.json(await envelope(req.user._id, day, triviaPayload(run, questions, day)));
  } catch (err) {
    next(err);
  }
});

gameRouter.post('/daily/trivia/answer', async (req, res, next) => {
  try {
    const questionIndex = int(req.body?.index);
    const choice = int(req.body?.choice);
    if (questionIndex === null || choice === null) return res.status(400).json({ error: 'Pick an answer.' });

    const day = todayIST();
    const defaultQuestions = dailyPuzzles(day).trivia;
    let run = await loadRun(req.user._id, day, 'trivia');
    if (!run) run = newTriviaRun();
    const questions = run.questions ?? defaultQuestions;
    const isReplay = (run.round ?? 1) > 1;

    const applied = submitTriviaAnswer(run, questions, questionIndex, choice);
    if (applied.error) return res.status(400).json({ error: applied.error });

    let rewards = null;
    let sweep = false;
    await saveRun(req.user._id, day, 'trivia', run);

    if (applied.done && !run.awarded) {
      run.awarded = true;
      await saveRun(req.user._id, day, 'trivia', run);
      rewards = isReplay
        ? { xp: Math.round(run.score * 0.06), dp: Math.round(run.score * 0.08), coins: Math.round(run.score * 0.03) }
        : { xp: Math.round(run.score * 0.2), dp: Math.round(run.score * 0.25), coins: Math.round(run.score * 0.1) };
      await grantRewards(req.user._id, day, isReplay ? 'trivia-replay' : 'trivia', rewards);
      if (!isReplay) {
        await bumpQuests(req.user._id, day, 'trivia_finished', 1);
        sweep = (await recordModeCompletion(req.user._id, day)).sweep;
      }
    }

    res.json(
      await envelope(req.user._id, day, triviaPayload(run, questions, day), {
        result: applied,
        rewards,
        sweep,
        notice: applied.done ? modeFinishedNotice('trivia', run.round) : null,
      }),
    );
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Title Run Dynasty
// ---------------------------------------------------------------------------
async function loadTitleRun(userId) {
  const row = await TitleRun.findOne({ userId }).lean();
  if (!row) return null;
  const parsed = row.state;
  const validShape =
    Array.isArray(parsed?.slots) &&
    parsed.slots.length === 11 &&
    (parsed.current === null || Array.isArray(parsed.current?.candidates));
  if (!validShape) return { run: newTitleRun(), day: row.day };
  return { run: parsed, day: row.day };
}

async function saveTitleRun(userId, run, day) {
  await TitleRun.updateOne(
    { userId },
    { $set: { state: run, day, awarded: true } },
    { upsert: true },
  );
}

async function titleEnvelope(userId, run, day, extra = {}) {
  const user = await User.findById(userId);
  return {
    state: titleRunPayload(run),
    user: publicUser(user),
    quests: await questsWithProgress(userId, day),
    ...extra,
  };
}

gameRouter.get('/titlerun', async (req, res, next) => {
  try {
    const day = todayIST();
    const stored = await loadTitleRun(req.user._id);
    const run = stored?.run ?? newTitleRun();
    if (!stored) await saveTitleRun(req.user._id, run, null);
    res.json(await titleEnvelope(req.user._id, run, day, { maxRerolls: MAX_REROLLS }));
  } catch (err) {
    next(err);
  }
});

gameRouter.post('/titlerun/spin', async (req, res, next) => {
  try {
    const day = todayIST();
    const stored = await loadTitleRun(req.user._id);
    const run = stored?.run ?? newTitleRun();
    const applied = spinReel(run);
    if (applied.error) return res.status(400).json({ error: applied.error });
    await saveTitleRun(req.user._id, run, stored?.day ?? null);
    res.json(await titleEnvelope(req.user._id, run, day, { maxRerolls: MAX_REROLLS }));
  } catch (err) {
    next(err);
  }
});

gameRouter.post('/titlerun/assign', async (req, res, next) => {
  try {
    const slot = int(req.body?.slot);
    const playerId = int(req.body?.playerId);
    if (slot === null) return res.status(400).json({ error: 'Pick a squad slot.' });

    const day = todayIST();
    const stored = await loadTitleRun(req.user._id);
    const run = stored?.run ?? newTitleRun();
    const applied = assignSlot(run, slot, playerId);
    if (applied.error) return res.status(400).json({ error: applied.error });
    await saveTitleRun(req.user._id, run, stored?.day ?? null);
    res.json(await titleEnvelope(req.user._id, run, day, { maxRerolls: MAX_REROLLS }));
  } catch (err) {
    next(err);
  }
});

gameRouter.post('/titlerun/captain', async (req, res, next) => {
  try {
    const slot = int(req.body?.slot);
    if (slot === null) return res.status(400).json({ error: 'Pick a squad slot for captain.' });
    const day = todayIST();
    const stored = await loadTitleRun(req.user._id);
    const run = stored?.run ?? newTitleRun();
    const applied = setCaptainSlot(run, slot);
    if (applied.error) return res.status(400).json({ error: applied.error });
    await saveTitleRun(req.user._id, run, stored?.day ?? null);
    res.json(await titleEnvelope(req.user._id, run, day, { maxRerolls: MAX_REROLLS }));
  } catch (err) {
    next(err);
  }
});

gameRouter.post('/titlerun/boost', async (req, res, next) => {
  try {
    const day = todayIST();
    const stored = await loadTitleRun(req.user._id);
    const run = stored?.run;
    if (!run || run.results) return res.status(400).json({ error: 'Start a draft before buying extra re-rolls.' });
    const spent = await spendCoins(req.user._id, day, 'titlerun-reroll', 25);
    if (!spent.ok) return res.status(400).json({ error: spent.error });
    run.rerolls += 3;
    await saveTitleRun(req.user._id, run, stored?.day ?? null);
    res.json(await titleEnvelope(req.user._id, run, day, { maxRerolls: MAX_REROLLS, notice: '+3 Reel Re-rolls added (-25 CR)' }));
  } catch (err) {
    next(err);
  }
});

gameRouter.post('/titlerun/simulate', async (req, res, next) => {
  try {
    const day = todayIST();
    const stored = await loadTitleRun(req.user._id);
    const run = stored?.run ?? newTitleRun();
    const applied = simulateSeason(run);
    if (applied.error) return res.status(400).json({ error: applied.error });

    let rewards = null;
    if (stored?.day !== day) {
      rewards = run.results.wonFinal
        ? { xp: 200, dp: 300, coins: 100 }
        : run.results.qualified
          ? { xp: 120, dp: 150, coins: 50 }
          : { xp: 60, dp: 80, coins: 20 };
      await grantRewards(req.user._id, day, 'title-run', rewards);
      if (run.results.wonFinal) await bumpQuests(req.user._id, day, 'title_won', 1);
    }
    await saveTitleRun(req.user._id, run, day);

    res.json(
      await titleEnvelope(req.user._id, run, day, {
        maxRerolls: MAX_REROLLS,
        rewards,
        notice: rewards ? 'Title Run pays out once per day — draft again anytime.' : 'Season simulated — start a new draft anytime.',
      }),
    );
  } catch (err) {
    next(err);
  }
});

gameRouter.post('/titlerun/reset', async (req, res, next) => {
  try {
    const day = todayIST();
    const stored = await loadTitleRun(req.user._id);
    const run = newTitleRun();
    await saveTitleRun(req.user._id, run, stored?.day ?? null);
    res.json(await titleEnvelope(req.user._id, run, day, { maxRerolls: MAX_REROLLS }));
  } catch (err) {
    next(err);
  }
});
