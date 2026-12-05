/**
 * Franchise Path — deduce the cricketer from their chronological IPL stints.
 *
 * Two stints are visible at the start; every miss unlocks the next one. Five
 * misses and the timeline is complete but the run is lost.
 */
export const STARTING_STINTS = 2;
export const MAX_MISSES = 5;

export function newPathRun(target) {
  return {
    targetId: target.id,
    revealed: Math.min(STARTING_STINTS, target.path.length),
    misses: [],
    status: 'playing',
  };
}

export function submitPathGuess(run, target, player) {
  if (run.status !== 'playing') return { error: 'This path run is already over.' };
  if (run.misses.includes(player.name)) return { error: 'You already guessed that player.' };

  if (player.id === target.id) {
    run.status = 'won';
    run.revealed = target.path.length;
    return { correct: true, status: run.status };
  }

  run.misses.push(player.name);
  const previousReveal = run.revealed;
  run.revealed = Math.min(target.path.length, run.revealed + 1);
  if (run.misses.length >= MAX_MISSES) run.status = 'lost';

  return {
    correct: false,
    status: run.status,
    unlocked: run.revealed > previousReveal,
    misses: run.misses.length,
  };
}
