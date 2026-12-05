/**
 * The daily engine.
 *
 * Every puzzle is derived deterministically from the IST calendar date, so all
 * players receive the same board on the same day and rotating a new day is
 * never a matter of shipping new content. Answers never leave the server until
 * a run is over.
 */
import { config } from './config.js';
import { PLAYERS, RECORDS, SEASON_ROWS, TRIVIA } from './data/index.js';
import { SOLVABLE_BOARDS } from './data/grid-boards.js';

const DAY_MS = 86400000;
const IPL_DAY_ONE = Date.parse('2008-04-18T00:00:00Z');

/** Current IST calendar day as YYYY-MM-DD. */
export function todayIST(now = Date.now()) {
  return new Date(now + config.istOffsetMs).toISOString().slice(0, 10);
}

export function shiftDay(day, delta) {
  return new Date(Date.parse(`${day}T00:00:00Z`) + delta * DAY_MS).toISOString().slice(0, 10);
}

export function yesterdayOf(day) {
  return shiftDay(day, -1);
}

/** How many days of IPL history this puzzle set is (Daily #N). */
export function dayNumber(day) {
  return Math.floor((Date.parse(`${day}T00:00:00Z`) - IPL_DAY_ONE) / DAY_MS) + 1;
}

/** Milliseconds until the next IST midnight rollover. */
export function msUntilReset(now = Date.now()) {
  return DAY_MS - ((now + config.istOffsetMs) % DAY_MS);
}

/** Stable 32-bit string hash (FNV-1a). */
export function hashString(value) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Deterministic PRNG seeded by a string — same day, same sequence. */
export function seededRng(seed) {
  let state = hashString(seed);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(list, rng) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const PATH_POOL = PLAYERS.filter((player) => player.path.length >= 2);
const TRIVIA_ROUND = 10;

const cache = new Map();

export function dailyPuzzles(day = todayIST()) {
  const cached = cache.get(day);
  if (cached) return cached;

  const rng = seededRng(`daily:${day}`);
  const wordleTarget = PLAYERS[Math.floor(rng() * PLAYERS.length)];
  const gridBoard = SOLVABLE_BOARDS[Math.floor(rng() * SOLVABLE_BOARDS.length)];
  const pathTarget = PATH_POOL[Math.floor(rng() * PATH_POOL.length)];

  const triviaPool = shuffle(TRIVIA, seededRng(`trivia-pick:${day}`)).slice(0, TRIVIA_ROUND);
  const trivia = triviaPool.map((question) => {
    const options = shuffle(question.options, seededRng(`trivia-options:${day}:${question.id}`));
    return {
      id: question.id,
      q: question.q,
      category: question.category,
      options,
      answerIndex: options.indexOf(question.answer),
      exp: question.exp,
    };
  });

  const latest = SEASON_ROWS[SEASON_ROWS.length - 1];
  const puzzles = {
    day,
    dayNumber: dayNumber(day),
    wordle: { target: wordleTarget },
    grid: { board: gridBoard },
    path: { target: pathTarget },
    trivia,
    headline: {
      season: latest?.season ?? null,
      champion: latest?.champion ?? null,
      matchesPlayed: RECORDS.matchesPlayed,
      seasons: RECORDS.seasons,
    },
  };

  cache.set(day, puzzles);
  if (cache.size > 6) {
    for (const key of [...cache.keys()].sort()) {
      if (key !== day && cache.size > 4) cache.delete(key);
    }
  }
  return puzzles;
}

export { TRIVIA_ROUND };
