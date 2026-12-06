import test from 'node:test';
import assert from 'node:assert/strict';

import { PLAYERS } from '../server/data/index.js';
import { SOLVABLE_BOARDS } from '../server/data/grid-boards.js';
import { dailyPuzzles } from '../server/daily.js';
import { MAX_GUESSES, newWordleRun, submitWordleGuess, wordleClue } from '../server/game/wordle.js';
import { STARTING_LIVES, newGridRun, revealGrid, submitGridCell } from '../server/game/grid.js';
import { MAX_MISSES, newPathRun, submitPathGuess } from '../server/game/path.js';
import { newTriviaRun, submitTriviaAnswer } from '../server/game/trivia.js';
import { MAX_REROLLS, SLOTS, assignSlot, computeSquadMetrics, newTitleRun, setCaptainSlot, simulateSeason, spinReel } from '../server/game/titlerun.js';

test('dailyPuzzles is deterministic per IST day', () => {
  const a = dailyPuzzles('2026-04-18');
  const b = dailyPuzzles('2026-04-18');
  assert.equal(a.wordle.target.id, b.wordle.target.id);
  assert.equal(a.grid.board.index, b.grid.board.index);
  assert.equal(a.path.target.id, b.path.target.id);
  assert.equal(a.trivia.length, 10);
});

test('wordleClue and submitWordleGuess handle exact match and duplicate guard', () => {
  const target = PLAYERS[0];
  const other = PLAYERS[1];
  const run = newWordleRun(target.id);

  const miss = submitWordleGuess(run, other, target);
  assert.equal(miss.won, false);
  assert.equal(miss.ended, false);

  const dup = submitWordleGuess(run, other, target);
  assert.ok(dup.error);

  const win = submitWordleGuess(run, target, target);
  assert.equal(win.won, true);
  assert.equal(win.ended, true);
  assert.equal(run.status, 'won');

  const exactClue = wordleClue(target, target);
  assert.equal(exactClue.nation.state, 'exact');
  assert.equal(exactClue.team.state, 'exact');
  assert.equal(MAX_GUESSES, 6);

  // Team yellow only fires when target actually played for guess.currentTeam
  const kohli = { country: 'India', role: 'Batter', currentTeam: 'RCB', teams: ['RCB'], debut: 2008, titles: 0, matches: 250 };
  const multiTeam = { country: 'India', role: 'Batter', currentTeam: 'PBKS', teams: ['RCB', 'PBKS'], debut: 2013, titles: 0, matches: 160 };
  assert.equal(wordleClue(multiTeam, kohli).team.state, 'miss'); // Kohli never played for PBKS
  assert.equal(wordleClue(kohli, multiTeam).team.state, 'close'); // multiTeam formerly played for RCB
});

test('3x3 grid boards are solvable and enforce unique players', () => {
  assert.ok(SOLVABLE_BOARDS.length >= 16);
  const board = SOLVABLE_BOARDS[0];
  const run = newGridRun(board);
  assert.equal(run.lives, STARTING_LIVES);

  const validPlayer = PLAYERS.find((p) => board.rows[0].test(p) && board.cols[0].test(p));
  assert.ok(validPlayer);

  const ok = submitGridCell(run, board, 0, validPlayer.id);
  assert.equal(ok.valid, true);

  const dup = submitGridCell(run, board, 1, validPlayer.id);
  assert.ok(dup.error);

  revealGrid(run, board);
  assert.equal(run.status, 'revealed');
  assert.equal(run.cells.filter(Boolean).length, 9);
});

test('franchise path reveals stints on miss and completes on target', () => {
  const target = PLAYERS.find((p) => p.path.length >= 3);
  const wrong = PLAYERS.find((p) => p.id !== target.id);
  const run = newPathRun(target);
  const initialRevealed = run.revealed;

  const res1 = submitPathGuess(run, target, wrong);
  assert.equal(res1.correct, false);
  assert.ok(run.revealed >= initialRevealed);

  const res2 = submitPathGuess(run, target, target);
  assert.equal(res2.correct, true);
  assert.equal(run.status, 'won');
  assert.equal(MAX_MISSES, 5);
});

test('trivia tracks score, streak, and finishes after 10 questions', () => {
  const questions = dailyPuzzles('2026-04-18').trivia;
  const run = newTriviaRun();

  for (let i = 0; i < questions.length; i += 1) {
    const res = submitTriviaAnswer(run, questions, i, questions[i].answerIndex);
    assert.equal(res.correct, true);
    assert.equal(res.done, i === questions.length - 1);
  }
  assert.equal(run.status, 'finished');
  assert.equal(run.bestStreak, 10);
  assert.ok(run.score > 1000);
});

test('title run supports 11-player XI draft with team-year reel candidates, chemistry, and simulation', () => {
  const run = newTitleRun();
  assert.equal(run.rerolls, MAX_REROLLS);
  assert.equal(SLOTS.length, 11);
  assert.ok(run.current.team);
  assert.ok(run.current.year >= 2008);
  assert.ok(run.current.candidates.length >= 2);

  const spun = spinReel(run);
  assert.equal(spun.rerolls, MAX_REROLLS - 1);
  assert.ok(run.current.candidates.length >= 1);

  const seenPlayers = new Set();
  for (let i = 0; i < SLOTS.length; i += 1) {
    const pick = run.current.candidates.find((c) => !seenPlayers.has(c.playerId)) || run.current.candidates[0];
    assert.ok(!seenPlayers.has(pick.playerId));
    seenPlayers.add(pick.playerId);
    const assigned = assignSlot(run, i, pick.playerId);
    assert.equal(assigned.slotIndex, i);
  }
  assert.equal(run.status, 'ready');
  assert.equal(seenPlayers.size, 11);

  const cap = setCaptainSlot(run, 2);
  assert.equal(cap.captainSlot, 2);

  const metrics = computeSquadMetrics(run);
  assert.ok(metrics.totalOvr >= metrics.baseOvr);

  const sim = simulateSeason(run);
  assert.equal(sim.results.log.length, 14);
  assert.ok(typeof sim.results.nrr === 'number');
  assert.ok(sim.results.log[0].myScore.includes('/'));
  if (sim.results.qualified) {
    assert.ok(sim.results.playoffs);
    assert.ok(sim.results.playoffs.mvp);
    assert.ok(sim.results.playoffs.q1.myScore.includes('/'));
  }
});
