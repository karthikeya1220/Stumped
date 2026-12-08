import crypto from 'node:crypto';
import express from 'express';
import { PLAYER_BY_ID, PLAYERS, TRIVIA, searchPlayers } from '../data/index.js';
import { SOLVABLE_BOARDS } from '../data/grid-boards.js';
import { dailyPuzzles, msUntilReset, todayIST } from '../daily.js';
import { loadRun, saveRun } from '../runs.js';
import { sql, tx } from '../db.js';
import { grantRewards, spendCoins, publicUser, bumpQuests, questsWithProgress, recordModeCompletion, findUser } from '../progress.js';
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
function envelope(userId, day, state, extra = {}) {
  const user = findUser(userId);
  return {
    state,
    user: publicUser(user),
    quests: questsWithProgress(userId, day),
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

gameRouter.get('/daily/wordle', (req, res) => {
  const day = todayIST();
  const { wordle } = dailyPuzzles(day);
  let run = loadRun(req.user.id, day, 'wordle');
  if (!run) {
    run = newWordleRun(wordle.target.id);
    saveRun(req.user.id, day, 'wordle', run);
  }
  const target = PLAYER_BY_ID.get(run.targetId) ?? wordle.target;
  res.json(envelope(req.user.id, day, wordlePayload(run, target, day)));
});

gameRouter.post('/daily/wordle/new', (req, res) => {
  const day = todayIST();
  const prev = loadRun(req.user.id, day, 'wordle');
  const nextTarget = pickRandomExcluding(PLAYERS, (p) => p.id === prev?.targetId);
  const run = { ...newWordleRun(nextTarget.id), round: (prev?.round ?? 1) + 1 };
  saveRun(req.user.id, day, 'wordle', run);
  res.json(envelope(req.user.id, day, wordlePayload(run, nextTarget, day)));
});

gameRouter.post('/daily/wordle/hint', (req, res) => {
  const day = todayIST();
  const { wordle } = dailyPuzzles(day);

  const outcome = tx(() => {
    const run = loadRun(req.user.id, day, 'wordle');
    if (!run || run.status !== 'playing') return { error: 'Start or resume a Wordle round first.' };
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

    if (!pool.length) return { error: 'All scout hints already revealed for this round.' };

    const spent = spendCoins(req.user.id, day, 'wordle-hint', 30);
    if (!spent.ok) return { error: spent.error };

    const picked = pool[crypto.randomInt(0, pool.length)];
    run.hints.push(picked);
    saveRun(req.user.id, day, 'wordle', run);
    return { run, target, picked };
  });

  if (outcome.error) return fail(res, 400, outcome.error);
  res.json(
    envelope(req.user.id, day, wordlePayload(outcome.run, outcome.target, day), {
      notice: `Scout Hint: ${outcome.picked.label} is ${outcome.picked.value} (-30 CR)`,
    }),
  );
});

gameRouter.post('/daily/wordle/guess', (req, res) => {
  const playerId = int(req.body?.playerId);
  if (playerId === null) return fail(res, 400, 'Pick a player to guess.');

  const day = todayIST();
  const { wordle } = dailyPuzzles(day);
  const guessPlayer = PLAYER_BY_ID.get(playerId);
  if (!guessPlayer) return fail(res, 400, 'Unknown player.');

  const outcome = tx(() => {
    let run = loadRun(req.user.id, day, 'wordle');
    if (!run) run = newWordleRun(wordle.target.id);
    const target = PLAYER_BY_ID.get(run.targetId) ?? wordle.target;
    const isReplay = (run.round ?? 1) > 1;

    const applied = submitWordleGuess(run, guessPlayer, target);
    if (applied.error) return { error: applied.error };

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
      saveRun(req.user.id, day, 'wordle', run);
      grantRewards(req.user.id, day, isReplay ? 'wordle-replay' : 'wordle', rewards);
      if (!isReplay) {
        bumpQuests(req.user.id, day, applied.won ? 'wordle_solved' : 'wordle_tried', 1);
        if (applied.won && applied.attempts <= 3) bumpQuests(req.user.id, day, 'wordle_under3', 1);
        sweep = recordModeCompletion(req.user.id, day, 'wordle').sweep;
      }
    } else {
      saveRun(req.user.id, day, 'wordle', run);
    }

    return {
      run,
      target,
      result: {
        correct: applied.won,
        attempts: applied.attempts,
        clue: applied.clue,
        target: applied.ended ? publicPlayer(target) : null,
      },
      rewards,
      sweep,
    };
  });

  if (outcome.error) return fail(res, 400, outcome.error);

  res.json(
    envelope(req.user.id, day, wordlePayload(outcome.run, outcome.target, day), {
      result: outcome.result,
      rewards: outcome.rewards,
      sweep: outcome.sweep,
      notice: outcome.run.status !== 'playing' ? modeFinishedNotice('wordle', outcome.run.round) : null,
    }),
  );
});

// ---------------------------------------------------------------------------
// 3×3 Grid
// ---------------------------------------------------------------------------
function cellRarityPct(boardIndex, cellIndex, playerId) {
  const total = sql(
    'SELECT COALESCE(SUM(picks), 0) AS total FROM grid_picks WHERE board_index = ? AND cell_index = ?',
  ).get(boardIndex, cellIndex)?.total ?? 0;
  if (!total) return null;
  const mine = sql(
    'SELECT picks FROM grid_picks WHERE board_index = ? AND cell_index = ? AND player_id = ?',
  ).get(boardIndex, cellIndex, playerId)?.picks ?? 0;
  return Math.max(1, Math.round((mine / total) * 100));
}

function gridPayload(run, board, day) {
  const cells = run.cells.map((cell, idx) =>
    cell
      ? {
          player: publicPlayer(PLAYER_BY_ID.get(cell.playerId)),
          auto: Boolean(cell.auto),
          rarity: cell.auto ? null : cellRarityPct(run.boardIndex ?? board.index, idx, cell.playerId),
        }
      : null,
  );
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

gameRouter.get('/daily/grid', (req, res) => {
  const day = todayIST();
  const puzzles = dailyPuzzles(day);
  let run = loadRun(req.user.id, day, 'grid');
  if (!run) {
    run = newGridRun(puzzles.grid.board);
    saveRun(req.user.id, day, 'grid', run);
  }
  const board = SOLVABLE_BOARDS[run.boardIndex] ?? puzzles.grid.board;
  res.json(envelope(req.user.id, day, gridPayload(run, board, day)));
});

gameRouter.post('/daily/grid/new', (req, res) => {
  const day = todayIST();
  const prev = loadRun(req.user.id, day, 'grid');
  const nextBoard = pickRandomExcluding(SOLVABLE_BOARDS, (b) => b.index === prev?.boardIndex);
  const run = { ...newGridRun(nextBoard), round: (prev?.round ?? 1) + 1 };
  saveRun(req.user.id, day, 'grid', run);
  res.json(envelope(req.user.id, day, gridPayload(run, nextBoard, day)));
});

gameRouter.post('/daily/grid/cell', (req, res) => {
  const index = int(req.body?.index);
  const playerId = int(req.body?.playerId);
  if (index === null || playerId === null) return fail(res, 400, 'Pick a cell and a player.');

  const day = todayIST();
  const puzzles = dailyPuzzles(day);
  const player = PLAYER_BY_ID.get(playerId);
  if (!player) return fail(res, 400, 'Unknown player.');

  const outcome = tx(() => {
    let run = loadRun(req.user.id, day, 'grid');
    if (!run) run = newGridRun(puzzles.grid.board);
    const board = SOLVABLE_BOARDS[run.boardIndex] ?? puzzles.grid.board;
    const isReplay = (run.round ?? 1) > 1;

    const applied = submitGridCell(run, board, index, playerId);
    if (applied.error) return { error: applied.error };

    if (applied.valid) {
      sql(
        `INSERT INTO grid_picks (board_index, cell_index, player_id, picks)
         VALUES (?, ?, ?, 1)
         ON CONFLICT (board_index, cell_index, player_id) DO UPDATE SET picks = grid_picks.picks + 1`,
      ).run(run.boardIndex ?? board.index, index, playerId);
      if (!isReplay) bumpQuests(req.user.id, day, 'grid_filled', 1);
    }

    const ended = run.status === 'won' || run.status === 'lost';
    let rewards = null;
    let sweep = false;

    saveRun(req.user.id, day, 'grid', run);

    if (ended && !run.awarded) {
      run.awarded = true;
      saveRun(req.user.id, day, 'grid', run);
      if (isReplay) {
        rewards = run.status === 'won' ? { xp: 50, dp: 60, coins: 20 } : { xp: 15, dp: 10, coins: 0 };
      } else {
        rewards = run.status === 'won' ? { xp: 180, dp: 220, coins: 80 } : { xp: 40, dp: 30, coins: 10 };
      }
      grantRewards(req.user.id, day, isReplay ? 'grid-replay' : 'grid', rewards);
      if (!isReplay) {
        if (run.status === 'won') bumpQuests(req.user.id, day, 'grid_solved', 1);
        sweep = recordModeCompletion(req.user.id, day, 'grid').sweep;
      }
    }

    return { run, board, applied, rewards, sweep };
  });

  if (outcome.error) return fail(res, 400, outcome.error);

  res.json(
    envelope(req.user.id, day, gridPayload(outcome.run, outcome.board, day), {
      result: {
        valid: outcome.applied.valid,
        lives: outcome.run.lives,
        player: publicPlayer(player),
      },
      rewards: outcome.rewards,
      sweep: outcome.sweep,
      notice: outcome.run.status !== 'playing' ? modeFinishedNotice('grid', outcome.run.round) : null,
    }),
  );
});

gameRouter.post('/daily/grid/life', (req, res) => {
  const day = todayIST();
  const defaultBoard = dailyPuzzles(day).grid.board;

  const outcome = tx(() => {
    const run = loadRun(req.user.id, day, 'grid');
    if (!run || run.status !== 'playing') return { error: 'Extra life is only available during an active grid.' };
    if (run.lives >= STARTING_LIVES) return { error: 'Lives are already full.' };

    const spent = spendCoins(req.user.id, day, 'grid-life', 40);
    if (!spent.ok) return { error: spent.error };

    run.lives += 1;
    saveRun(req.user.id, day, 'grid', run);
    const board = SOLVABLE_BOARDS[run.boardIndex] ?? defaultBoard;
    return { run, board };
  });

  if (outcome.error) return fail(res, 400, outcome.error);
  res.json(
    envelope(req.user.id, day, gridPayload(outcome.run, outcome.board, day), {
      notice: '+1 Extra Life added (-40 CR)',
    }),
  );
});

gameRouter.post('/daily/grid/reveal', (req, res) => {
  const day = todayIST();
  const defaultBoard = dailyPuzzles(day).grid.board;

  const outcome = tx(() => {
    let run = loadRun(req.user.id, day, 'grid');
    if (!run) run = newGridRun(defaultBoard);
    const board = SOLVABLE_BOARDS[run.boardIndex] ?? defaultBoard;
    if (run.status === 'won' || run.status === 'revealed') return { run, board, reveal: false };

    revealGrid(run, board);
    saveRun(req.user.id, day, 'grid', run);
    let sweep = false;
    if (!run.awarded) {
      run.awarded = true;
      saveRun(req.user.id, day, 'grid', run);
      if ((run.round ?? 1) === 1) {
        sweep = recordModeCompletion(req.user.id, day, 'grid').sweep;
      }
    }
    return { run, board, reveal: true, sweep };
  });

  res.json(
    envelope(req.user.id, day, gridPayload(outcome.run, outcome.board, day), {
      sweep: outcome.sweep ?? false,
      notice: outcome.reveal ? 'Answers revealed — start a new game anytime.' : null,
    }),
  );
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

gameRouter.get('/daily/path', (req, res) => {
  const day = todayIST();
  const puzzles = dailyPuzzles(day);
  let run = loadRun(req.user.id, day, 'path');
  if (!run) {
    run = newPathRun(puzzles.path.target);
    saveRun(req.user.id, day, 'path', run);
  }
  const target = PLAYER_BY_ID.get(run.targetId) ?? puzzles.path.target;
  res.json(envelope(req.user.id, day, pathPayload(run, target, day)));
});

gameRouter.post('/daily/path/new', (req, res) => {
  const day = todayIST();
  const prev = loadRun(req.user.id, day, 'path');
  const nextTarget = pickRandomExcluding(PATH_POOL, (p) => p.id === prev?.targetId);
  const run = { ...newPathRun(nextTarget), round: (prev?.round ?? 1) + 1 };
  saveRun(req.user.id, day, 'path', run);
  res.json(envelope(req.user.id, day, pathPayload(run, nextTarget, day)));
});

gameRouter.post('/daily/path/guess', (req, res) => {
  const playerId = int(req.body?.playerId);
  if (playerId === null) return fail(res, 400, 'Pick a player.');

  const day = todayIST();
  const defaultTarget = dailyPuzzles(day).path.target;
  const player = PLAYER_BY_ID.get(playerId);
  if (!player) return fail(res, 400, 'Unknown player.');

  const outcome = tx(() => {
    let run = loadRun(req.user.id, day, 'path');
    if (!run) run = newPathRun(defaultTarget);
    const target = PLAYER_BY_ID.get(run.targetId) ?? defaultTarget;
    const isReplay = (run.round ?? 1) > 1;

    const applied = submitPathGuess(run, target, player);
    if (applied.error) return { error: applied.error };

    let rewards = null;
    let sweep = false;
    saveRun(req.user.id, day, 'path', run);

    if (run.status !== 'playing' && !run.awarded) {
      run.awarded = true;
      saveRun(req.user.id, day, 'path', run);
      if (isReplay) {
        rewards = applied.correct ? { xp: 35, dp: 45, coins: 15 } : { xp: 10, dp: 10, coins: 0 };
      } else {
        rewards = applied.correct ? { xp: 120, dp: 160, coins: 55 } : { xp: 40, dp: 30, coins: 10 };
      }
      grantRewards(req.user.id, day, isReplay ? 'path-replay' : 'path', rewards);
      if (!isReplay) {
        if (applied.correct) bumpQuests(req.user.id, day, 'path_solved', 1);
        sweep = recordModeCompletion(req.user.id, day, 'path').sweep;
      }
    }

    return { run, target, applied, rewards, sweep };
  });

  if (outcome.error) return fail(res, 400, outcome.error);

  res.json(
    envelope(req.user.id, day, pathPayload(outcome.run, outcome.target, day), {
      result: { correct: outcome.applied.correct, unlocked: Boolean(outcome.applied.unlocked) },
      rewards: outcome.rewards,
      sweep: outcome.sweep,
      notice: outcome.run.status !== 'playing' ? modeFinishedNotice('path', outcome.run.round) : null,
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

gameRouter.get('/daily/trivia', (req, res) => {
  const day = todayIST();
  const defaultQuestions = dailyPuzzles(day).trivia;
  let run = loadRun(req.user.id, day, 'trivia');
  if (!run) {
    run = newTriviaRun();
    saveRun(req.user.id, day, 'trivia', run);
  }
  const questions = run.questions ?? defaultQuestions;
  res.json(envelope(req.user.id, day, triviaPayload(run, questions, day)));
});

gameRouter.post('/daily/trivia/new', (req, res) => {
  const day = todayIST();
  const prev = loadRun(req.user.id, day, 'trivia');
  const questions = buildRandomTriviaRound();
  const run = { ...newTriviaRun(), round: (prev?.round ?? 1) + 1, questions };
  saveRun(req.user.id, day, 'trivia', run);
  res.json(envelope(req.user.id, day, triviaPayload(run, questions, day)));
});

gameRouter.post('/daily/trivia/answer', (req, res) => {
  const questionIndex = int(req.body?.index);
  const choice = int(req.body?.choice);
  if (questionIndex === null || choice === null) return fail(res, 400, 'Pick an answer.');

  const day = todayIST();
  const defaultQuestions = dailyPuzzles(day).trivia;

  const outcome = tx(() => {
    let run = loadRun(req.user.id, day, 'trivia');
    if (!run) run = newTriviaRun();
    const questions = run.questions ?? defaultQuestions;
    const isReplay = (run.round ?? 1) > 1;

    const applied = submitTriviaAnswer(run, questions, questionIndex, choice);
    if (applied.error) return { error: applied.error };

    let rewards = null;
    let sweep = false;
    saveRun(req.user.id, day, 'trivia', run);

    if (applied.done && !run.awarded) {
      run.awarded = true;
      saveRun(req.user.id, day, 'trivia', run);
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
      grantRewards(req.user.id, day, isReplay ? 'trivia-replay' : 'trivia', rewards);
      if (!isReplay) {
        bumpQuests(req.user.id, day, 'trivia_finished', 1);
        sweep = recordModeCompletion(req.user.id, day, 'trivia').sweep;
      }
    }

    return { run, questions, applied, rewards, sweep };
  });

  if (outcome.error) return fail(res, 400, outcome.error);

  res.json(
    envelope(req.user.id, day, triviaPayload(outcome.run, outcome.questions, day), {
      result: outcome.applied,
      rewards: outcome.rewards,
      sweep: outcome.sweep,
      notice: outcome.applied.done ? modeFinishedNotice('trivia', outcome.run.round) : null,
    }),
  );
});

// ---------------------------------------------------------------------------
// Title Run (persistent, replayable)
// ---------------------------------------------------------------------------
function loadTitleRun(userId) {
  const row = sql('SELECT state, day, awarded FROM title_runs WHERE user_id = ?').get(userId);
  if (!row) return null;
  const parsed = JSON.parse(row.state);
  const validShape =
    Array.isArray(parsed?.slots) &&
    parsed.slots.length === 11 &&
    (parsed.current === null || Array.isArray(parsed.current?.candidates));
  if (!validShape) {
    return { run: newTitleRun(), day: row.day, resetOld: true };
  }
  return { run: parsed, day: row.day };
}

function saveTitleRun(userId, run, day) {
  sql(
    `INSERT INTO title_runs (user_id, state, day, awarded, updated_at)
     VALUES (?, ?, ?, 1, ?)
     ON CONFLICT (user_id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at`,
  ).run(userId, JSON.stringify(run), day, Date.now());
}

function titleEnvelope(userId, run, day, extra = {}) {
  const user = findUser(userId);
  return {
    state: titleRunPayload(run),
    user: publicUser(user),
    quests: questsWithProgress(userId, day),
    ...extra,
  };
}

gameRouter.get('/titlerun', (req, res) => {
  const day = todayIST();
  const stored = loadTitleRun(req.user.id);
  const run = stored?.run ?? newTitleRun();
  if (!stored) saveTitleRun(req.user.id, run, null);
  res.json(titleEnvelope(req.user.id, run, day, { maxRerolls: MAX_REROLLS }));
});

gameRouter.post('/titlerun/spin', (req, res) => {
  const day = todayIST();
  const stored = loadTitleRun(req.user.id);
  const run = stored?.run ?? newTitleRun();

  const applied = spinReel(run);
  if (applied.error) return fail(res, 400, applied.error);
  saveTitleRun(req.user.id, run, stored?.day ?? null);
  res.json(titleEnvelope(req.user.id, run, day, { maxRerolls: MAX_REROLLS }));
});

gameRouter.post('/titlerun/assign', (req, res) => {
  const slot = int(req.body?.slot);
  const playerId = int(req.body?.playerId);
  if (slot === null) return fail(res, 400, 'Pick a squad slot.');

  const day = todayIST();
  const stored = loadTitleRun(req.user.id);
  const run = stored?.run ?? newTitleRun();

  const applied = assignSlot(run, slot, playerId);
  if (applied.error) return fail(res, 400, applied.error);
  saveTitleRun(req.user.id, run, stored?.day ?? null);
  res.json(titleEnvelope(req.user.id, run, day, { maxRerolls: MAX_REROLLS }));
});

gameRouter.post('/titlerun/captain', (req, res) => {
  const slot = int(req.body?.slot);
  if (slot === null) return fail(res, 400, 'Pick a squad slot for captain.');

  const day = todayIST();
  const stored = loadTitleRun(req.user.id);
  const run = stored?.run ?? newTitleRun();

  const applied = setCaptainSlot(run, slot);
  if (applied.error) return fail(res, 400, applied.error);
  saveTitleRun(req.user.id, run, stored?.day ?? null);
  res.json(titleEnvelope(req.user.id, run, day, { maxRerolls: MAX_REROLLS }));
});

gameRouter.post('/titlerun/simulate', (req, res) => {
  const day = todayIST();
  const stored = loadTitleRun(req.user.id);
  const run = stored?.run ?? newTitleRun();

  const applied = simulateSeason(run);
  if (applied.error) return fail(res, 400, applied.error);

  const outcome = tx(() => {
    let rewards = null;
    if (stored?.day !== day) {
      rewards = run.results.wonFinal
        ? { xp: 200, dp: 300, coins: 100 }
        : run.results.qualified
          ? { xp: 120, dp: 150, coins: 50 }
          : { xp: 60, dp: 80, coins: 20 };
      grantRewards(req.user.id, day, 'title-run', rewards);
      if (run.results.wonFinal) bumpQuests(req.user.id, day, 'title_won', 1);
    }
    saveTitleRun(req.user.id, run, day);
    return { rewards };
  });

  res.json(
    titleEnvelope(req.user.id, run, day, {
      maxRerolls: MAX_REROLLS,
      rewards: outcome.rewards,
      notice: outcome.rewards
        ? 'Title Run pays out once per day — draft again anytime.'
        : 'Season simulated — start a new draft anytime.',
    }),
  );
});

gameRouter.post('/titlerun/reset', (req, res) => {
  const day = todayIST();
  const stored = loadTitleRun(req.user.id);
  const seed = req.body?.seed ? String(req.body.seed).slice(0, 32) : null;
  const run = newTitleRun({ seed });
  saveTitleRun(req.user.id, run, stored?.day ?? null);
  res.json(titleEnvelope(req.user.id, run, day, { maxRerolls: MAX_REROLLS }));
});

gameRouter.post('/titlerun/wildcard', (req, res) => {
  const kind = String(req.body?.kind ?? '');
  const slot = req.body?.slot === undefined ? null : int(req.body?.slot);
  const day = todayIST();
  const stored = loadTitleRun(req.user.id);
  const run = stored?.run ?? newTitleRun();

  const applied = useWildcard(run, kind, slot);
  if (applied.error) return fail(res, 400, applied.error);
  saveTitleRun(req.user.id, run, stored?.day ?? null);
  res.json(titleEnvelope(req.user.id, run, day, { maxRerolls: MAX_REROLLS }));
});

gameRouter.post('/titlerun/impact', (req, res) => {
  const day = todayIST();
  const stored = loadTitleRun(req.user.id);
  const run = stored?.run ?? newTitleRun();

  const applied = draftImpactPlayer(run);
  if (applied.error) return fail(res, 400, applied.error);
  saveTitleRun(req.user.id, run, stored?.day ?? null);
  res.json(titleEnvelope(req.user.id, run, day, { maxRerolls: MAX_REROLLS }));
});

gameRouter.post('/titlerun/boost', (req, res) => {
  const day = todayIST();
  const stored = loadTitleRun(req.user.id);
  const run = stored?.run;
  if (!run || run.results) return fail(res, 400, 'Start a draft before buying extra re-rolls.');

  const outcome = tx(() => {
    const spent = spendCoins(req.user.id, day, 'titlerun-reroll', 25);
    if (!spent.ok) return { error: spent.error };
    run.rerolls += 3;
    saveTitleRun(req.user.id, run, stored?.day ?? null);
    return { run };
  });

  if (outcome.error) return fail(res, 400, outcome.error);
  res.json(
    titleEnvelope(req.user.id, outcome.run, day, {
      maxRerolls: MAX_REROLLS,
      notice: '+3 Reel Re-rolls added (-25 CR)',
    }),
  );
});

// ---------------------------------------------------------------------------
// IPL Mega Auction (persistent, replayable)
// ---------------------------------------------------------------------------
function loadAuctionRun(userId) {
  const row = sql('SELECT state, day FROM auction_runs WHERE user_id = ?').get(userId);
  if (!row) return null;
  return { run: JSON.parse(row.state), day: row.day };
}

function saveAuctionRun(userId, run, day) {
  sql(
    `INSERT INTO auction_runs (user_id, state, day, awarded, updated_at)
     VALUES (?, ?, ?, 1, ?)
     ON CONFLICT (user_id) DO UPDATE SET state = excluded.state, day = excluded.day, updated_at = excluded.updated_at`,
  ).run(userId, JSON.stringify(run), day, Date.now());
}

function auctionEnvelope(userId, run, day, extra = {}) {
  return {
    state: auctionPayload(run),
    user: publicUser(findUser(userId)),
    quests: questsWithProgress(userId, day),
    ...extra,
  };
}

function maybeRewardAuction(userId, run, storedDay, day) {
  if (!run.finished || storedDay === day) return null;
  const rewards = run.won ? { xp: 180, dp: 260, coins: 90 } : { xp: 70, dp: 90, coins: 25 };
  grantRewards(userId, day, 'auction', rewards);
  return rewards;
}

gameRouter.get('/auction', (req, res) => {
  const day = todayIST();
  const stored = loadAuctionRun(req.user.id);
  const run = stored?.run ?? newAuctionRun();
  if (!stored) saveAuctionRun(req.user.id, run, null);
  res.json(auctionEnvelope(req.user.id, run, day));
});

gameRouter.post('/auction/start', (req, res) => {
  const day = todayIST();
  const stored = loadAuctionRun(req.user.id);
  const variant = req.body?.variant === 'season' ? 'season' : 'sixes';
  const franchise = String(req.body?.franchise ?? 'CSK').toUpperCase();
  const run = newAuctionRun({ variant, franchise });
  saveAuctionRun(req.user.id, run, stored?.day ?? null);
  res.json(auctionEnvelope(req.user.id, run, day));
});

gameRouter.post('/auction/bid', (req, res) => {
  const day = todayIST();
  const stored = loadAuctionRun(req.user.id);
  const run = stored?.run ?? newAuctionRun();
  const max = req.body?.max === undefined || req.body?.max === null ? null : int(req.body.max);

  const applied = bidAuction(run, max);
  if (applied.error) return fail(res, 400, applied.error);

  const rewards = tx(() => {
    const r = maybeRewardAuction(req.user.id, run, stored?.day, day);
    saveAuctionRun(req.user.id, run, r ? day : stored?.day ?? null);
    return r;
  });
  res.json(auctionEnvelope(req.user.id, run, day, { result: applied, rewards }));
});

gameRouter.post('/auction/pass', (req, res) => {
  const day = todayIST();
  const stored = loadAuctionRun(req.user.id);
  const run = stored?.run ?? newAuctionRun();

  const applied = passAuction(run);
  if (applied.error) return fail(res, 400, applied.error);

  const rewards = tx(() => {
    const r = maybeRewardAuction(req.user.id, run, stored?.day, day);
    saveAuctionRun(req.user.id, run, r ? day : stored?.day ?? null);
    return r;
  });
  res.json(auctionEnvelope(req.user.id, run, day, { result: applied, rewards }));
});

gameRouter.post('/auction/rtm', (req, res) => {
  const day = todayIST();
  const stored = loadAuctionRun(req.user.id);
  const run = stored?.run ?? newAuctionRun();
  const accept = Boolean(req.body?.accept);

  const applied = resolveRtm(run, accept);
  if (applied.error) return fail(res, 400, applied.error);

  const rewards = tx(() => {
    const r = maybeRewardAuction(req.user.id, run, stored?.day, day);
    saveAuctionRun(req.user.id, run, r ? day : stored?.day ?? null);
    return r;
  });
  res.json(auctionEnvelope(req.user.id, run, day, { result: applied, rewards }));
});

// ---------------------------------------------------------------------------
// 10s Blitz (Higher or Out)
// ---------------------------------------------------------------------------
function loadBlitzRun(userId) {
  const row = sql('SELECT state, best_streak, day FROM blitz_runs WHERE user_id = ?').get(userId);
  if (!row) return null;
  return { run: JSON.parse(row.state), bestStreak: row.best_streak ?? 0, day: row.day };
}

function saveBlitzRun(userId, run, day) {
  sql(
    `INSERT INTO blitz_runs (user_id, state, best_streak, day, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (user_id) DO UPDATE SET
       state = excluded.state,
       best_streak = MAX(blitz_runs.best_streak, excluded.best_streak),
       day = excluded.day,
       updated_at = excluded.updated_at`,
  ).run(userId, JSON.stringify(run), run.bestStreak ?? 0, day, Date.now());
}

function blitzEnvelope(userId, run, day, extra = {}) {
  return {
    state: blitzPayload(run),
    user: publicUser(findUser(userId)),
    quests: questsWithProgress(userId, day),
    ...extra,
  };
}

gameRouter.get('/blitz', (req, res) => {
  const day = todayIST();
  const stored = loadBlitzRun(req.user.id);
  const run = stored?.run ?? newBlitzRun();
  if (!stored) saveBlitzRun(req.user.id, run, null);
  res.json(blitzEnvelope(req.user.id, run, day));
});

gameRouter.post('/blitz/start', (req, res) => {
  const day = todayIST();
  const stored = loadBlitzRun(req.user.id);
  const variant = req.body?.variant === 'sixes' ? 'sixes' : 'mixed';
  const run = newBlitzRun({ variant, bestStreak: stored?.bestStreak ?? 0 });
  saveBlitzRun(req.user.id, run, stored?.day ?? null);
  res.json(blitzEnvelope(req.user.id, run, day));
});

gameRouter.post('/blitz/guess', (req, res) => {
  const day = todayIST();
  const stored = loadBlitzRun(req.user.id);
  const run = stored?.run ?? newBlitzRun();
  const guess = String(req.body?.guess ?? '');

  const applied = submitBlitzGuess(run, guess);
  if (applied.error) return fail(res, 400, applied.error);

  const rewards = tx(() => {
    let r = null;
    if (run.finished && stored?.day !== day && run.streak > 0) {
      r = { xp: 40 + run.streak * 10, dp: 50 + run.streak * 15, coins: Math.min(80, 10 + run.streak * 5) };
      grantRewards(req.user.id, day, 'blitz', r);
    }
    saveBlitzRun(req.user.id, run, r ? day : stored?.day ?? null);
    return r;
  });

  res.json(blitzEnvelope(req.user.id, run, day, { result: applied, rewards }));
});

gameRouter.post('/blitz/chance', (req, res) => {
  const day = todayIST();
  const stored = loadBlitzRun(req.user.id);
  const run = stored?.run;
  if (!run || !run.finished) return fail(res, 400, 'No finished run to revive.');

  const outcome = tx(() => {
    let spentFree = false;
    if ((run.freeChances ?? 0) > 0) {
      run.freeChances -= 1;
      spentFree = true;
    } else {
      const spent = spendCoins(req.user.id, day, 'blitz-chance', SECOND_CHANCE_COST);
      if (!spent.ok) return { error: spent.error };
    }
    const revived = reviveBlitzRun(run);
    if (revived.error) return { error: revived.error };
    saveBlitzRun(req.user.id, run, stored?.day ?? null);
    return { spentFree, revived };
  });

  if (outcome.error) return fail(res, 400, outcome.error);
  res.json(
    blitzEnvelope(req.user.id, run, day, {
      notice: outcome.spentFree
        ? 'Free Second Chance used — keep your streak alive!'
        : `Second Chance used (-${SECOND_CHANCE_COST} CR)`,
    }),
  );
});

export { publicPlayer };
