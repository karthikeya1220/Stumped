import crypto from 'node:crypto';
import express from 'express';
import { PLAYER_BY_ID, PLAYERS, TRIVIA, searchPlayers } from '../data/index.js';
import { SOLVABLE_BOARDS } from '../data/grid-boards.js';
import { dailyPuzzles, msUntilReset, todayIST } from '../daily.js';
import { loadRun, saveRun } from '../runs.js';
import { AuctionRun, BlitzRun, GridPick, TitleRun } from '../models/index.js';
import {
  bumpQuests,
  findUser,
  grantRewards,
  publicUser,
  questsWithProgress,
  recordModeCompletion,
  spendCoins,
} from '../progress.js';
import { MAX_GUESSES, freeWordleClues, newWordleRun, submitWordleGuess } from '../game/wordle.js';
import { STARTING_LIVES, gridFilled, newGridRun, revealGrid, submitGridCell } from '../game/grid.js';
import { MAX_MISSES, newPathRun, submitPathGuess } from '../game/path.js';
import { newTriviaRun, submitTriviaAnswer } from '../game/trivia.js';
import {
  MAX_REROLLS,
  assignSlot,
  draftImpactPlayer,
  newTitleRun,
  setCaptainSlot,
  simulateSeason,
  spinReel,
  titleRunPayload,
  useWildcard,
} from '../game/titlerun.js';
import {
  auctionPayload,
  bidAuction,
  newAuctionRun,
  passAuction,
  resolveRtm,
} from '../game/auction.js';
import {
  SECOND_CHANCE_COST,
  blitzPayload,
  newBlitzRun,
  reviveBlitzRun,
  submitBlitzGuess,
} from '../game/blitz.js';
import { fail } from '../http.js';

export const gameRouter = express.Router();

const PATH_POOL = PLAYERS.filter((player) => player.path.length >= 2);

const publicPlayer = (player) =>
  player
    ? {
        id: player.id,
        name: player.name,
        flag: player.flag,
        country: player.country,
        role: player.role,
        team: player.currentTeam,
        teams: player.teams,
        debut: player.debut,
        titles: player.titles,
        runs: player.runs,
        wickets: player.wickets,
        matches: player.matches,
        captain: player.captain,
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
    .map((question) => {
      const options = shuffleRandom(question.options);
      return {
        id: question.id,
        q: question.q,
        category: question.category,
        options,
        answerIndex: options.indexOf(question.answer),
        exp: question.exp,
      };
    });
}

// ---------------------------------------------------------------------------
// Shared response helpers
// ---------------------------------------------------------------------------
async function envelope(userId, day, state, extra = {}) {
  const [user, quests] = await Promise.all([findUser(userId), questsWithProgress(userId, day)]);
  return {
    state,
    user: publicUser(user),
    quests,
    msUntilReset: msUntilReset(),
    ...extra,
  };
}

function modeFinishedNotice(mode, round = 1) {
  if (round > 1) return 'Practice round complete — play another anytime.';
  const labels = { wordle: 'Wordle', grid: 'Grid', path: 'Franchise Path', trivia: 'Trivia' };
  return `${labels[mode] ?? mode} logged for today's sweep.`;
}

const int = (value) => (Number.isInteger(value) ? value : null);

// ---------------------------------------------------------------------------
// Player search
// ---------------------------------------------------------------------------
gameRouter.get('/players', (req, res) => {
  const query = String(req.query.q ?? '').slice(0, 40);
  res.json({ players: searchPlayers(query, 8) });
});

const photoCache = new Map();

gameRouter.get('/player-photo', async (req, res) => {
  const name = String(req.query.name ?? '').trim().slice(0, 80);
  if (!name) return res.json({ url: null });
  if (photoCache.has(name)) {
    return res.json({ url: photoCache.get(name) });
  }
  try {
    const slug = encodeURIComponent(name.replace(/\s+/g, '_'));
    const resp = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`, {
      headers: { 'User-Agent': 'StumpedCricketGame/1.0' },
      signal: AbortSignal.timeout(4000),
    });
    if (!resp.ok) {
      photoCache.set(name, null);
      return res.json({ url: null });
    }
    const data = await resp.json();
    const url = data?.thumbnail?.source ?? null;
    photoCache.set(name, url);
    return res.json({ url });
  } catch {
    return res.json({ url: null });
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
    guesses: run.guesses.map((guess) => ({
      player: publicPlayer(PLAYER_BY_ID.get(guess.playerId)),
      clue: guess.clue,
    })),
    hints: run.hints ?? [],
    freeClues: freeWordleClues(target, run.guesses.length),
    target: run.status === 'playing' ? null : publicPlayer(target),
    reward: { dp: 150, coins: 50, xp: 120 },
  };
}

gameRouter.get('/daily/wordle', async (req, res) => {
  const day = todayIST();
  const { wordle } = dailyPuzzles(day);
  let run = await loadRun(req.user._id, day, 'wordle');
  if (!run) {
    run = newWordleRun(wordle.target.id);
    await saveRun(req.user._id, day, 'wordle', run);
  }
  const target = PLAYER_BY_ID.get(run.targetId) ?? wordle.target;
  res.json(await envelope(req.user._id, day, wordlePayload(run, target, day)));
});

gameRouter.post('/daily/wordle/new', async (req, res) => {
  const day = todayIST();
  const prev = await loadRun(req.user._id, day, 'wordle');
  const nextTarget = pickRandomExcluding(PLAYERS, (p) => p.id === prev?.targetId);
  const run = { ...newWordleRun(nextTarget.id), round: (prev?.round ?? 1) + 1 };
  await saveRun(req.user._id, day, 'wordle', run);
  res.json(await envelope(req.user._id, day, wordlePayload(run, nextTarget, day)));
});

gameRouter.post('/daily/wordle/hint', async (req, res) => {
  const day = todayIST();
  const { wordle } = dailyPuzzles(day);

  const run = await loadRun(req.user._id, day, 'wordle');
  if (!run || run.status !== 'playing') return fail(res, 400, 'Start or resume a Wordle round first.');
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

  if (!pool.length) return fail(res, 400, 'All scout hints already revealed for this round.');

  const spent = await spendCoins(req.user._id, day, 'wordle-hint', 30);
  if (!spent.ok) return fail(res, 400, spent.error);

  const picked = pool[crypto.randomInt(0, pool.length)];
  run.hints.push(picked);
  await saveRun(req.user._id, day, 'wordle', run);

  res.json(
    await envelope(req.user._id, day, wordlePayload(run, target, day), {
      notice: `Scout Hint: ${picked.label} is ${picked.value} (-30 CR)`,
    }),
  );
});

gameRouter.post('/daily/wordle/guess', async (req, res) => {
  const playerId = int(req.body?.playerId);
  if (playerId === null) return fail(res, 400, 'Pick a player to guess.');

  const day = todayIST();
  const { wordle } = dailyPuzzles(day);
  const guessPlayer = PLAYER_BY_ID.get(playerId);
  if (!guessPlayer) return fail(res, 400, 'Unknown player.');

  let run = await loadRun(req.user._id, day, 'wordle');
  if (!run) run = newWordleRun(wordle.target.id);
  const target = PLAYER_BY_ID.get(run.targetId) ?? wordle.target;
  const isReplay = (run.round ?? 1) > 1;

  const applied = submitWordleGuess(run, guessPlayer, target);
  if (applied.error) return fail(res, 400, applied.error);

  let rewards = null;
  let sweep = false;
  if (applied.ended && !run.awarded) {
    run.awarded = true;
    if (isReplay) {
      rewards = applied.won ? { xp: 35, dp: 45, coins: 15 } : { xp: 10, dp: 10, coins: 0 };
    } else {
      rewards = applied.won
        ? {
            xp: 120,
            dp: 150 + (MAX_GUESSES - applied.attempts) * 25,
            coins: 50 + (MAX_GUESSES - applied.attempts) * 5,
          }
        : { xp: 30, dp: 20, coins: 5 };
    }
    await saveRun(req.user._id, day, 'wordle', run);
    await grantRewards(req.user._id, day, isReplay ? 'wordle-replay' : 'wordle', rewards);
    if (!isReplay) {
      await bumpQuests(req.user._id, day, applied.won ? 'wordle_solved' : 'wordle_tried', 1);
      if (applied.won && applied.attempts <= 3) await bumpQuests(req.user._id, day, 'wordle_under3', 1);
      sweep = (await recordModeCompletion(req.user._id, day, 'wordle')).sweep;
    }
  } else {
    await saveRun(req.user._id, day, 'wordle', run);
  }

  res.json(
    await envelope(req.user._id, day, wordlePayload(run, target, day), {
      result: {
        correct: applied.won,
        attempts: applied.attempts,
        clue: applied.clue,
        target: applied.ended ? publicPlayer(target) : null,
      },
      rewards,
      sweep,
      notice: run.status !== 'playing' ? modeFinishedNotice('wordle', run.round) : null,
    }),
  );
});

// ---------------------------------------------------------------------------
// 3×3 Grid
// ---------------------------------------------------------------------------
async function gridPayload(run, board, day) {
  const boardIndex = run.boardIndex ?? board.index;
  const pickRows = await GridPick.find({ boardIndex }).lean();
  const cellTotals = new Map();
  const playerCellPicks = new Map();
  for (const row of pickRows) {
    cellTotals.set(row.cellIndex, (cellTotals.get(row.cellIndex) ?? 0) + (row.picks ?? 0));
    playerCellPicks.set(`${row.cellIndex}:${row.playerId}`, row.picks ?? 0);
  }

  const cells = run.cells.map((cell, idx) => {
    if (!cell) return null;
    let rarity = null;
    if (!cell.auto) {
      const total = cellTotals.get(idx) ?? 0;
      if (total > 0) {
        const mine = playerCellPicks.get(`${idx}:${cell.playerId}`) ?? 0;
        rarity = Math.max(1, Math.round((mine / total) * 100));
      }
    }
    return {
      player: publicPlayer(PLAYER_BY_ID.get(cell.playerId)),
      auto: Boolean(cell.auto),
      rarity,
    };
  });

  const rarities = cells.filter((c) => c && typeof c.rarity === 'number').map((c) => c.rarity);
  const immaculateScore = rarities.length
    ? Math.round(rarities.reduce((sum, r) => sum + r, 0) / rarities.length)
    : null;

  return {
    mode: 'grid',
    day,
    round: run.round ?? 1,
    status: run.status,
    rows: board.rows.map((row) => row.label),
    cols: board.cols.map((col) => col.label),
    cells,
    lives: run.lives,
    maxLives: STARTING_LIVES,
    filled: gridFilled(run),
    immaculateScore,
  };
}

gameRouter.get('/daily/grid', async (req, res) => {
  const day = todayIST();
  const puzzles = dailyPuzzles(day);
  let run = await loadRun(req.user._id, day, 'grid');
  if (!run) {
    run = newGridRun(puzzles.grid.board);
    await saveRun(req.user._id, day, 'grid', run);
  }
  const board = SOLVABLE_BOARDS[run.boardIndex] ?? puzzles.grid.board;
  res.json(await envelope(req.user._id, day, await gridPayload(run, board, day)));
});

gameRouter.post('/daily/grid/new', async (req, res) => {
  const day = todayIST();
  const prev = await loadRun(req.user._id, day, 'grid');
  const nextBoard = pickRandomExcluding(SOLVABLE_BOARDS, (b) => b.index === prev?.boardIndex);
  const run = { ...newGridRun(nextBoard), round: (prev?.round ?? 1) + 1 };
  await saveRun(req.user._id, day, 'grid', run);
  res.json(await envelope(req.user._id, day, await gridPayload(run, nextBoard, day)));
});

gameRouter.post('/daily/grid/cell', async (req, res) => {
  const index = int(req.body?.index);
  const playerId = int(req.body?.playerId);
  if (index === null || index < 0 || index > 8) return fail(res, 400, 'Choose a grid cell.');
  if (playerId === null) return fail(res, 400, 'Pick a player.');

  const day = todayIST();
  const puzzles = dailyPuzzles(day);
  const player = PLAYER_BY_ID.get(playerId);
  if (!player) return fail(res, 400, 'Unknown player.');

  let run = await loadRun(req.user._id, day, 'grid');
  if (!run) run = newGridRun(puzzles.grid.board);
  const board = SOLVABLE_BOARDS[run.boardIndex] ?? puzzles.grid.board;
  const isReplay = (run.round ?? 1) > 1;

  const applied = submitGridCell(run, board, index, playerId);
  if (applied.error) return fail(res, 400, applied.error);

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
    if (isReplay) {
      rewards = run.status === 'won' ? { xp: 50, dp: 60, coins: 20 } : { xp: 15, dp: 10, coins: 0 };
    } else {
      rewards = run.status === 'won' ? { xp: 180, dp: 220, coins: 80 } : { xp: 40, dp: 30, coins: 10 };
    }
    await grantRewards(req.user._id, day, isReplay ? 'grid-replay' : 'grid', rewards);
    if (!isReplay) {
      if (run.status === 'won') await bumpQuests(req.user._id, day, 'grid_solved', 1);
      sweep = (await recordModeCompletion(req.user._id, day, 'grid')).sweep;
    }
  }

  res.json(
    await envelope(req.user._id, day, await gridPayload(run, board, day), {
      result: {
        valid: applied.valid,
        lives: run.lives,
        player: publicPlayer(player),
      },
      rewards,
      sweep,
      notice: run.status !== 'playing' ? modeFinishedNotice('grid', run.round) : null,
    }),
  );
});

gameRouter.post('/daily/grid/life', async (req, res) => {
  const day = todayIST();
  const defaultBoard = dailyPuzzles(day).grid.board;

  const run = await loadRun(req.user._id, day, 'grid');
  if (!run || run.status !== 'playing') {
    return fail(res, 400, 'Extra life is only available during an active grid.');
  }
  if (run.lives >= STARTING_LIVES) return fail(res, 400, 'Lives are already full.');

  const spent = await spendCoins(req.user._id, day, 'grid-life', 40);
  if (!spent.ok) return fail(res, 400, spent.error);

  run.lives += 1;
  await saveRun(req.user._id, day, 'grid', run);
  const board = SOLVABLE_BOARDS[run.boardIndex] ?? defaultBoard;

  res.json(
    await envelope(req.user._id, day, await gridPayload(run, board, day), {
      notice: '+1 Extra Life added (-40 CR)',
    }),
  );
});

gameRouter.post('/daily/grid/reveal', async (req, res) => {
  const day = todayIST();
  const defaultBoard = dailyPuzzles(day).grid.board;

  let run = await loadRun(req.user._id, day, 'grid');
  if (!run) run = newGridRun(defaultBoard);
  const board = SOLVABLE_BOARDS[run.boardIndex] ?? defaultBoard;
  if (run.status === 'won' || run.status === 'revealed') {
    return res.json(
      await envelope(req.user._id, day, await gridPayload(run, board, day), {
        sweep: false,
        notice: null,
      }),
    );
  }

  revealGrid(run, board);
  await saveRun(req.user._id, day, 'grid', run);
  let sweep = false;
  if (!run.awarded) {
    run.awarded = true;
    await saveRun(req.user._id, day, 'grid', run);
    if ((run.round ?? 1) === 1) {
      sweep = (await recordModeCompletion(req.user._id, day, 'grid')).sweep;
    }
  }

  res.json(
    await envelope(req.user._id, day, await gridPayload(run, board, day), {
      sweep,
      notice: 'Answers revealed — start a new game anytime.',
    }),
  );
});

// ---------------------------------------------------------------------------
// Franchise Path
// ---------------------------------------------------------------------------
function pathPayload(run, target, day) {
  return {
    mode: 'path',
    day,
    round: run.round ?? 1,
    status: run.status,
    revealed: run.revealed,
    totalStints: target.path.length,
    stints: target.path.slice(0, run.revealed),
    misses: run.misses.map((id) => publicPlayer(PLAYER_BY_ID.get(id))),
    maxMisses: MAX_MISSES,
    target: run.status === 'playing' ? null : publicPlayer(target),
    reward: { dp: 160, coins: 55, xp: 120 },
  };
}

gameRouter.get('/daily/path', async (req, res) => {
  const day = todayIST();
  const defaultTarget = dailyPuzzles(day).path.target;
  let run = await loadRun(req.user._id, day, 'path');
  if (!run) {
    run = newPathRun(defaultTarget);
    await saveRun(req.user._id, day, 'path', run);
  }
  const target = PLAYER_BY_ID.get(run.targetId) ?? defaultTarget;
  res.json(await envelope(req.user._id, day, pathPayload(run, target, day)));
});

gameRouter.post('/daily/path/new', async (req, res) => {
  const day = todayIST();
  const prev = await loadRun(req.user._id, day, 'path');
  const nextTarget = pickRandomExcluding(PATH_POOL, (p) => p.id === prev?.targetId);
  const run = { ...newPathRun(nextTarget), round: (prev?.round ?? 1) + 1 };
  await saveRun(req.user._id, day, 'path', run);
  res.json(await envelope(req.user._id, day, pathPayload(run, nextTarget, day)));
});

gameRouter.post('/daily/path/guess', async (req, res) => {
  const playerId = int(req.body?.playerId);
  if (playerId === null) return fail(res, 400, 'Pick a player.');

  const day = todayIST();
  const defaultTarget = dailyPuzzles(day).path.target;
  const player = PLAYER_BY_ID.get(playerId);
  if (!player) return fail(res, 400, 'Unknown player.');

  let run = await loadRun(req.user._id, day, 'path');
  if (!run) run = newPathRun(defaultTarget);
  const target = PLAYER_BY_ID.get(run.targetId) ?? defaultTarget;
  const isReplay = (run.round ?? 1) > 1;

  const applied = submitPathGuess(run, target, player);
  if (applied.error) return fail(res, 400, applied.error);

  let rewards = null;
  let sweep = false;
  await saveRun(req.user._id, day, 'path', run);

  if (run.status !== 'playing' && !run.awarded) {
    run.awarded = true;
    await saveRun(req.user._id, day, 'path', run);
    if (isReplay) {
      rewards = applied.correct ? { xp: 35, dp: 45, coins: 15 } : { xp: 10, dp: 10, coins: 0 };
    } else {
      rewards = applied.correct ? { xp: 120, dp: 160, coins: 55 } : { xp: 40, dp: 30, coins: 10 };
    }
    await grantRewards(req.user._id, day, isReplay ? 'path-replay' : 'path', rewards);
    if (!isReplay) {
      if (applied.correct) await bumpQuests(req.user._id, day, 'path_solved', 1);
      sweep = (await recordModeCompletion(req.user._id, day, 'path')).sweep;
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
    questions: questions.map((question) => ({
      id: question.id,
      q: question.q,
      category: question.category,
      options: question.options,
    })),
    answers: run.answers,
    index: run.answers.length,
    score: run.score,
    streak: run.streak,
    bestStreak: run.bestStreak,
    total: questions.length,
  };
}

gameRouter.get('/daily/trivia', async (req, res) => {
  const day = todayIST();
  const defaultQuestions = dailyPuzzles(day).trivia;
  let run = await loadRun(req.user._id, day, 'trivia');
  if (!run) {
    run = newTriviaRun();
    await saveRun(req.user._id, day, 'trivia', run);
  }
  const questions = run.questions ?? defaultQuestions;
  res.json(await envelope(req.user._id, day, triviaPayload(run, questions, day)));
});

gameRouter.post('/daily/trivia/new', async (req, res) => {
  const day = todayIST();
  const prev = await loadRun(req.user._id, day, 'trivia');
  const questions = buildRandomTriviaRound();
  const run = { ...newTriviaRun(), round: (prev?.round ?? 1) + 1, questions };
  await saveRun(req.user._id, day, 'trivia', run);
  res.json(await envelope(req.user._id, day, triviaPayload(run, questions, day)));
});

gameRouter.post('/daily/trivia/answer', async (req, res) => {
  const questionIndex = int(req.body?.index);
  const choice = int(req.body?.choice);
  if (questionIndex === null || choice === null) return fail(res, 400, 'Pick an answer.');

  const day = todayIST();
  const defaultQuestions = dailyPuzzles(day).trivia;

  let run = await loadRun(req.user._id, day, 'trivia');
  if (!run) run = newTriviaRun();
  const questions = run.questions ?? defaultQuestions;
  const isReplay = (run.round ?? 1) > 1;

  const applied = submitTriviaAnswer(run, questions, questionIndex, choice);
  if (applied.error) return fail(res, 400, applied.error);

  let rewards = null;
  let sweep = false;
  await saveRun(req.user._id, day, 'trivia', run);

  if (applied.done && !run.awarded) {
    run.awarded = true;
    await saveRun(req.user._id, day, 'trivia', run);
    if (isReplay) {
      rewards = {
        xp: Math.round(run.score * 0.06),
        dp: Math.round(run.score * 0.08),
        coins: Math.round(run.score * 0.03),
      };
    } else {
      rewards = {
        xp: Math.round(run.score * 0.2),
        dp: Math.round(run.score * 0.25),
        coins: Math.round(run.score * 0.1),
      };
    }
    await grantRewards(req.user._id, day, isReplay ? 'trivia-replay' : 'trivia', rewards);
    if (!isReplay) {
      await bumpQuests(req.user._id, day, 'trivia_finished', 1);
      sweep = (await recordModeCompletion(req.user._id, day, 'trivia')).sweep;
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
});

// ---------------------------------------------------------------------------
// Title Run (persistent, replayable)
// ---------------------------------------------------------------------------
async function loadTitleRun(userId) {
  const row = await TitleRun.findOne({ userId }).lean();
  if (!row) return null;
  const parsed = row.state;
  const validShape =
    Array.isArray(parsed?.slots) &&
    parsed.slots.length === 11 &&
    (parsed.current === null || Array.isArray(parsed.current?.candidates));
  if (!validShape) {
    return { run: newTitleRun(), day: row.day, resetOld: true };
  }
  return { run: parsed, day: row.day, resetOld: false };
}

async function saveTitleRun(userId, run, day) {
  await TitleRun.updateOne(
    { userId },
    { $set: { state: run, day, awarded: true } },
    { upsert: true },
  );
}

async function titleEnvelope(userId, run, day, extra = {}) {
  const [user, quests] = await Promise.all([findUser(userId), questsWithProgress(userId, day)]);
  return {
    state: titleRunPayload(run),
    user: publicUser(user),
    quests,
    ...extra,
  };
}

gameRouter.get('/titlerun', async (req, res) => {
  const day = todayIST();
  const stored = await loadTitleRun(req.user._id);
  const run = stored?.run ?? newTitleRun();
  if (!stored || stored.resetOld) await saveTitleRun(req.user._id, run, stored?.day ?? null);
  res.json(await titleEnvelope(req.user._id, run, day, { maxRerolls: MAX_REROLLS }));
});

gameRouter.post('/titlerun/spin', async (req, res) => {
  const day = todayIST();
  const stored = await loadTitleRun(req.user._id);
  const run = stored?.run ?? newTitleRun();
  const spun = spinReel(run);
  if (spun.error) return fail(res, 400, spun.error);
  await saveTitleRun(req.user._id, run, stored?.day ?? null);
  res.json(await titleEnvelope(req.user._id, run, day, { maxRerolls: MAX_REROLLS }));
});

gameRouter.post('/titlerun/assign', async (req, res) => {
  const slot = int(req.body?.slot);
  const playerId = int(req.body?.playerId);
  if (slot === null) return fail(res, 400, 'Choose an XI slot.');
  if (playerId === null) return fail(res, 400, 'Choose a candidate player.');

  const day = todayIST();
  const stored = await loadTitleRun(req.user._id);
  const run = stored?.run ?? newTitleRun();
  const applied = assignSlot(run, slot, playerId);
  if (applied.error) return fail(res, 400, applied.error);
  await saveTitleRun(req.user._id, run, stored?.day ?? null);
  res.json(await titleEnvelope(req.user._id, run, day, { maxRerolls: MAX_REROLLS }));
});

gameRouter.post('/titlerun/captain', async (req, res) => {
  const slot = int(req.body?.slot);
  if (slot === null) return fail(res, 400, 'Choose an XI slot.');
  const day = todayIST();
  const stored = await loadTitleRun(req.user._id);
  const run = stored?.run ?? newTitleRun();
  const applied = setCaptainSlot(run, slot);
  if (applied.error) return fail(res, 400, applied.error);
  await saveTitleRun(req.user._id, run, stored?.day ?? null);
  res.json(await titleEnvelope(req.user._id, run, day, { maxRerolls: MAX_REROLLS }));
});

gameRouter.post('/titlerun/simulate', async (req, res) => {
  const day = todayIST();
  const stored = await loadTitleRun(req.user._id);
  const run = stored?.run ?? newTitleRun();
  const sim = simulateSeason(run);
  if (sim.error) return fail(res, 400, sim.error);

  const alreadyPaidToday = stored?.day === day;
  let rewards = null;
  if (!alreadyPaidToday) {
    rewards = run.results.champion
      ? { xp: 200, dp: 300, coins: 100 }
      : run.results.madePlayoffs
        ? { xp: 100, dp: 140, coins: 40 }
        : { xp: 60, dp: 80, coins: 20 };
    await grantRewards(req.user._id, day, 'title-run', rewards);
    if (run.results.champion) await bumpQuests(req.user._id, day, 'title_won', 1);
  }
  await saveTitleRun(req.user._id, run, day);

  res.json(
    await titleEnvelope(req.user._id, run, day, {
      maxRerolls: MAX_REROLLS,
      rewards,
      notice: rewards
        ? 'Title Run pays out once per day — draft again anytime.'
        : 'Season simulated — start a new draft anytime.',
    }),
  );
});

gameRouter.post('/titlerun/reset', async (req, res) => {
  const day = todayIST();
  const stored = await loadTitleRun(req.user._id);
  const seed = req.body?.seed ? String(req.body.seed).slice(0, 32) : null;
  const run = newTitleRun({ seed });
  await saveTitleRun(req.user._id, run, stored?.day ?? null);
  res.json(await titleEnvelope(req.user._id, run, day, { maxRerolls: MAX_REROLLS }));
});

gameRouter.post('/titlerun/wildcard', async (req, res) => {
  const kind = String(req.body?.kind ?? '');
  const slot = req.body?.slot === undefined ? null : int(req.body?.slot);
  const day = todayIST();
  const stored = await loadTitleRun(req.user._id);
  const run = stored?.run ?? newTitleRun();

  const applied = useWildcard(run, kind, slot);
  if (applied.error) return fail(res, 400, applied.error);
  await saveTitleRun(req.user._id, run, stored?.day ?? null);
  res.json(await titleEnvelope(req.user._id, run, day, { maxRerolls: MAX_REROLLS }));
});

gameRouter.post('/titlerun/impact', async (req, res) => {
  const day = todayIST();
  const stored = await loadTitleRun(req.user._id);
  const run = stored?.run ?? newTitleRun();

  const applied = draftImpactPlayer(run);
  if (applied.error) return fail(res, 400, applied.error);
  await saveTitleRun(req.user._id, run, stored?.day ?? null);
  res.json(await titleEnvelope(req.user._id, run, day, { maxRerolls: MAX_REROLLS }));
});

gameRouter.post('/titlerun/boost', async (req, res) => {
  const day = todayIST();
  const stored = await loadTitleRun(req.user._id);
  const run = stored?.run;
  if (!run || run.results) return fail(res, 400, 'Start a draft before buying extra re-rolls.');

  const spent = await spendCoins(req.user._id, day, 'titlerun-reroll', 25);
  if (!spent.ok) return fail(res, 400, spent.error);

  run.rerolls += 3;
  await saveTitleRun(req.user._id, run, stored?.day ?? null);

  res.json(
    await titleEnvelope(req.user._id, run, day, {
      maxRerolls: MAX_REROLLS,
      notice: '+3 Reel Re-rolls added (-25 CR)',
    }),
  );
});

// ---------------------------------------------------------------------------
// IPL Mega Auction (persistent, replayable)
// ---------------------------------------------------------------------------
async function loadAuctionRun(userId) {
  const row = await AuctionRun.findOne({ userId }).lean();
  if (!row) return null;
  return { run: row.state, day: row.day };
}

async function saveAuctionRun(userId, run, day) {
  await AuctionRun.updateOne(
    { userId },
    { $set: { state: run, day, awarded: true } },
    { upsert: true },
  );
}

async function auctionEnvelope(userId, run, day, extra = {}) {
  const [user, quests] = await Promise.all([findUser(userId), questsWithProgress(userId, day)]);
  return {
    state: auctionPayload(run),
    user: publicUser(user),
    quests,
    ...extra,
  };
}

async function maybeRewardAuction(userId, run, storedDay, day) {
  if (!run.finished || storedDay === day) return null;
  const rewards = run.won ? { xp: 180, dp: 260, coins: 90 } : { xp: 70, dp: 90, coins: 25 };
  await grantRewards(userId, day, 'auction', rewards);
  return rewards;
}

gameRouter.get('/auction', async (req, res) => {
  const day = todayIST();
  const stored = await loadAuctionRun(req.user._id);
  const run = stored?.run ?? newAuctionRun();
  if (!stored) await saveAuctionRun(req.user._id, run, null);
  res.json(await auctionEnvelope(req.user._id, run, day));
});

gameRouter.post('/auction/start', async (req, res) => {
  const day = todayIST();
  const stored = await loadAuctionRun(req.user._id);
  const variant = req.body?.variant === 'season' ? 'season' : 'sixes';
  const franchise = String(req.body?.franchise ?? 'CSK').toUpperCase();
  const run = newAuctionRun({ variant, franchise });
  await saveAuctionRun(req.user._id, run, stored?.day ?? null);
  res.json(await auctionEnvelope(req.user._id, run, day));
});

gameRouter.post('/auction/bid', async (req, res) => {
  const day = todayIST();
  const stored = await loadAuctionRun(req.user._id);
  const run = stored?.run ?? newAuctionRun();
  const max = req.body?.max === undefined || req.body?.max === null ? null : int(req.body.max);

  const applied = bidAuction(run, max);
  if (applied.error) return fail(res, 400, applied.error);

  const rewards = await maybeRewardAuction(req.user._id, run, stored?.day, day);
  await saveAuctionRun(req.user._id, run, rewards ? day : stored?.day ?? null);
  res.json(await auctionEnvelope(req.user._id, run, day, { result: applied, rewards }));
});

gameRouter.post('/auction/pass', async (req, res) => {
  const day = todayIST();
  const stored = await loadAuctionRun(req.user._id);
  const run = stored?.run ?? newAuctionRun();

  const applied = passAuction(run);
  if (applied.error) return fail(res, 400, applied.error);

  const rewards = await maybeRewardAuction(req.user._id, run, stored?.day, day);
  await saveAuctionRun(req.user._id, run, rewards ? day : stored?.day ?? null);
  res.json(await auctionEnvelope(req.user._id, run, day, { result: applied, rewards }));
});

gameRouter.post('/auction/rtm', async (req, res) => {
  const day = todayIST();
  const stored = await loadAuctionRun(req.user._id);
  const run = stored?.run ?? newAuctionRun();
  const accept = Boolean(req.body?.accept);

  const applied = resolveRtm(run, accept);
  if (applied.error) return fail(res, 400, applied.error);

  const rewards = await maybeRewardAuction(req.user._id, run, stored?.day, day);
  await saveAuctionRun(req.user._id, run, rewards ? day : stored?.day ?? null);
  res.json(await auctionEnvelope(req.user._id, run, day, { result: applied, rewards }));
});

// ---------------------------------------------------------------------------
// 10s Blitz (Higher or Out)
// ---------------------------------------------------------------------------
async function loadBlitzRun(userId) {
  const row = await BlitzRun.findOne({ userId }).lean();
  if (!row) return null;
  return { run: row.state, bestStreak: row.bestStreak ?? 0, day: row.day };
}

async function saveBlitzRun(userId, run, day) {
  const existing = await BlitzRun.findOne({ userId }, { bestStreak: 1 }).lean();
  const bestStreak = Math.max(existing?.bestStreak ?? 0, run.bestStreak ?? 0);
  await BlitzRun.updateOne(
    { userId },
    { $set: { state: run, bestStreak, day } },
    { upsert: true },
  );
}

async function blitzEnvelope(userId, run, day, extra = {}) {
  const [user, quests] = await Promise.all([findUser(userId), questsWithProgress(userId, day)]);
  return {
    state: blitzPayload(run),
    user: publicUser(user),
    quests,
    ...extra,
  };
}

gameRouter.get('/blitz', async (req, res) => {
  const day = todayIST();
  const stored = await loadBlitzRun(req.user._id);
  const run = stored?.run ?? newBlitzRun();
  if (!stored) await saveBlitzRun(req.user._id, run, null);
  res.json(await blitzEnvelope(req.user._id, run, day));
});

gameRouter.post('/blitz/start', async (req, res) => {
  const day = todayIST();
  const stored = await loadBlitzRun(req.user._id);
  const variant = req.body?.variant === 'sixes' ? 'sixes' : 'mixed';
  const run = newBlitzRun({ variant, bestStreak: stored?.bestStreak ?? 0 });
  await saveBlitzRun(req.user._id, run, stored?.day ?? null);
  res.json(await blitzEnvelope(req.user._id, run, day));
});

gameRouter.post('/blitz/guess', async (req, res) => {
  const day = todayIST();
  const stored = await loadBlitzRun(req.user._id);
  const run = stored?.run ?? newBlitzRun();
  const guess = String(req.body?.guess ?? '');

  const applied = submitBlitzGuess(run, guess);
  if (applied.error) return fail(res, 400, applied.error);

  let rewards = null;
  if (run.finished && stored?.day !== day && run.streak > 0) {
    rewards = {
      xp: 40 + run.streak * 10,
      dp: 50 + run.streak * 15,
      coins: Math.min(80, 10 + run.streak * 5),
    };
    await grantRewards(req.user._id, day, 'blitz', rewards);
  }
  await saveBlitzRun(req.user._id, run, rewards ? day : stored?.day ?? null);

  res.json(await blitzEnvelope(req.user._id, run, day, { result: applied, rewards }));
});

gameRouter.post('/blitz/chance', async (req, res) => {
  const day = todayIST();
  const stored = await loadBlitzRun(req.user._id);
  const run = stored?.run;
  if (!run || !run.finished) return fail(res, 400, 'No finished run to revive.');

  let spentFree = false;
  if ((run.freeChances ?? 0) > 0) {
    run.freeChances -= 1;
    spentFree = true;
  } else {
    const spent = await spendCoins(req.user._id, day, 'blitz-chance', SECOND_CHANCE_COST);
    if (!spent.ok) return fail(res, 400, spent.error);
  }

  const revived = reviveBlitzRun(run);
  if (revived.error) return fail(res, 400, revived.error);
  await saveBlitzRun(req.user._id, run, stored?.day ?? null);

  res.json(
    await blitzEnvelope(req.user._id, run, day, {
      notice: spentFree
        ? 'Free Second Chance used — keep your streak alive!'
        : `Second Chance used (-${SECOND_CHANCE_COST} CR)`,
    }),
  );
});

export { publicPlayer };
