/**
 * IPL Player Wordle.
 *
 * Six attributes, each answered exact / close / miss. The mystery player never
 * leaves the server until the run is over. Clues carry only the state and a
 * direction arrow; the browser already has the guessed player's card to render.
 */
export const MAX_GUESSES = 6;
export const CLUE_KEYS = ['nation', 'role', 'team', 'debut', 'titles', 'matches'];

const MATCH_WINDOW = 20; // +/- appearances counts as "close"
const DEBUT_WINDOW = 2; // +/- seasons counts as "close"

const relation = (diff, window) => {
  if (diff === 0) return { state: 'exact', dir: null };
  const dir = diff > 0 ? 'up' : 'down';
  if (Math.abs(diff) <= window) return { state: 'close', dir };
  return { state: 'miss', dir };
};

export function wordleClue(guess, target) {
  const teamExact = guess.currentTeam === target.currentTeam;
  const formerTeam =
    !teamExact &&
    (guess.teams.includes(target.currentTeam) || target.teams.includes(guess.currentTeam));

  return {
    nation: guess.country === target.country ? { state: 'exact' } : { state: 'miss' },
    role: guess.role === target.role ? { state: 'exact' } : { state: 'miss' },
    team: teamExact
      ? { state: 'exact' }
      : formerTeam
        ? { state: 'close' }
        : { state: 'miss' },
    debut: relation(target.debut - guess.debut, DEBUT_WINDOW),
    titles: relation(target.titles - guess.titles, 1),
    matches: relation(target.matches - guess.matches, MATCH_WINDOW),
  };
}

export function newWordleRun(targetId) {
  return { targetId, status: 'playing', guesses: [] };
}

export function submitWordleGuess(run, guessPlayer, targetPlayer) {
  if (run.status !== 'playing') return { error: 'This Wordle run is already over.' };
  if (run.guesses.some((guess) => guess.playerId === guessPlayer.id)) {
    return { error: 'You already guessed that player.' };
  }

  const clue = wordleClue(guessPlayer, targetPlayer);
  run.guesses.push({ playerId: guessPlayer.id, clue });

  if (guessPlayer.id === targetPlayer.id) run.status = 'won';
  else if (run.guesses.length >= MAX_GUESSES) run.status = 'lost';

  return {
    clue,
    attempts: run.guesses.length,
    ended: run.status !== 'playing',
    won: run.status === 'won',
  };
}
