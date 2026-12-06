/**
 * IPL 3×3 Immaculate Grid.
 *
 * The browser only receives the nine cell criteria labels; membership is always
 * checked here, so a player cannot inspect the page or the network tab for the
 * answer key. Three lives per board, one reveal per board.
 */
import { cellMatches, answersFor } from '../data/grid-boards.js';
import { PLAYERS, PLAYER_BY_ID } from '../data/index.js';

export const STARTING_LIVES = 3;
const CELLS = 9;

export function newGridRun(board) {
  return {
    boardIndex: board.index,
    cells: Array(CELLS).fill(null),
    lives: STARTING_LIVES,
    status: 'playing',
  };
}

export function gridFilled(run) {
  return run.cells.filter(Boolean).length;
}

/** Pick a stable answer for a cell — the most-capped eligible player. */
export function answerFor(board, index) {
  const row = board.rows[Math.floor(index / 3)];
  const col = board.cols[index % 3];
  const options = answersFor(row, col);
  if (!options.length) return null;
  return [...options].sort((a, b) => b.matches - a.matches)[0];
}

export function submitGridCell(run, board, index, playerId) {
  if (run.status !== 'playing') return { error: 'This board is already closed.' };
  if (!Number.isInteger(index) || index < 0 || index >= CELLS) return { error: 'No such cell.' };
  if (run.cells[index]) return { error: 'That cell is already filled.' };
  if (run.lives <= 0) return { error: 'Out of lives.' };

  const player = PLAYER_BY_ID.get(playerId);
  if (!player) return { error: 'Unknown player.' };
  if (run.cells.some((cell) => cell?.playerId === player.id)) {
    return { error: 'Each player can only be used once per board.' };
  }

  const row = board.rows[Math.floor(index / 3)];
  const col = board.cols[index % 3];

  if (!cellMatches(row, col, player)) {
    run.lives = Math.max(0, run.lives - 1);
    if (run.lives === 0) run.status = 'lost';
    return { valid: false, lives: run.lives, status: run.status };
  }

  run.cells[index] = { playerId: player.id, auto: false };
  if (gridFilled(run) === CELLS) run.status = 'won';
  return { valid: true, lives: run.lives, status: run.status, filled: gridFilled(run) };
}

export function revealGrid(run, board) {
  if (run.status === 'won') return;
  for (let index = 0; index < CELLS; index += 1) {
    if (!run.cells[index]) {
      const answer = answerFor(board, index);
      if (answer) run.cells[index] = { playerId: answer.id, auto: true };
    }
  }
  run.status = 'revealed';
}

export function gridCellPlayers(run) {
  return run.cells.map((cell) => (cell ? PLAYER_BY_ID.get(cell.playerId) ?? null : null));
}

export { PLAYERS };
