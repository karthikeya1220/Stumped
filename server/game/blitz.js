/**
 * 10-Second Blitz (Higher or Out) — compare IPL players on a 10-second clock.
 * Supports pure 'sixes' mode or 'mixed' mode rotating across sixes, runs, wickets, and matches.
 */
import crypto from 'node:crypto';
import { PLAYERS } from '../data/index.js';

export const BLITZ_SECONDS = 10;
export const SECOND_CHANCE_COST = 30;
const STATS = ['sixes', 'runs', 'wickets', 'matches'];
const POOL = PLAYERS.filter((p) => (p.matches || 0) >= 25);

export function statForStreak(variant, streak) {
  if (variant === 'sixes') return 'sixes';
  const idx = Math.floor(streak / 5) % STATS.length;
  return STATS[idx];
}

function statValue(player, stat) {
  return Number(player?.[stat] ?? 0);
}

function pickPlayer(stat, excludeId = null, forbidValue = null) {
  const candidates = POOL.filter(
    (p) => p.id !== excludeId && (forbidValue === null || statValue(p, stat) !== forbidValue),
  );
  const source = candidates.length ? candidates : POOL;
  return source[crypto.randomInt(0, source.length)];
}

function cardOf(player, stat, includeStat) {
  const base = {
    id: player.id,
    name: player.name,
    role: player.role,
    team: player.currentTeam,
    teams: player.teams,
    matches: player.matches,
    flag: player.flag,
  };
  if (includeStat) {
    base.value = statValue(player, stat);
  }
  return base;
}

export function newBlitzRun({ variant = 'mixed', bestStreak = 0 } = {}) {
  const chosen = variant === 'sixes' ? 'sixes' : 'mixed';
  const stat = statForStreak(chosen, 0);
  const left = pickPlayer(stat);
  const right = pickPlayer(stat, left.id, statValue(left, stat));
  return {
    variant: chosen,
    stat,
    streak: 0,
    bestStreak,
    leftId: left.id,
    rightId: right.id,
    out: false,
    timedOut: false,
    finished: false,
    freeChances: 1,
    chancesUsed: 0,
  };
}

export function submitBlitzGuess(run, guess) {
  if (run.finished) return { error: 'This run is already over. Use a Second Chance or start a new run.' };
  if (!['higher', 'lower', 'timeout'].includes(guess)) {
    return { error: 'Guess must be higher, lower, or timeout.' };
  }

  const left = POOL.find((p) => p.id === run.leftId) ?? POOL[0];
  const right = POOL.find((p) => p.id === run.rightId) ?? POOL[1];
  const leftVal = statValue(left, run.stat);
  const rightVal = statValue(right, run.stat);

  if (guess === 'timeout') {
    run.out = true;
    run.timedOut = true;
    run.finished = true;
    return { correct: false, timedOut: true, leftVal, rightVal };
  }

  const isHigher = rightVal >= leftVal;
  const correct = (guess === 'higher' && isHigher) || (guess === 'lower' && !isHigher);

  if (correct) {
    run.streak += 1;
    run.bestStreak = Math.max(run.bestStreak ?? 0, run.streak);
    const nextStat = statForStreak(run.variant, run.streak);
    run.stat = nextStat;
    run.leftId = right.id;
    const nextRight = pickPlayer(nextStat, right.id, statValue(right, nextStat));
    run.rightId = nextRight.id;
    return { correct: true, streak: run.streak, leftVal, rightVal };
  }

  run.out = true;
  run.timedOut = false;
  run.finished = true;
  return { correct: false, timedOut: false, leftVal, rightVal };
}

export function reviveBlitzRun(run) {
  if (!run.finished) return { error: 'Run is still active.' };
  run.out = false;
  run.timedOut = false;
  run.finished = false;
  run.chancesUsed = (run.chancesUsed ?? 0) + 1;
  const left = POOL.find((p) => p.id === run.leftId) ?? POOL[0];
  const nextRight = pickPlayer(run.stat, left.id, statValue(left, run.stat));
  run.rightId = nextRight.id;
  return { revived: true, streak: run.streak };
}

export function blitzPayload(run) {
  const left = POOL.find((p) => p.id === run.leftId) ?? POOL[0];
  const right = POOL.find((p) => p.id === run.rightId) ?? POOL[1];
  return {
    variant: run.variant,
    stat: run.stat,
    streak: run.streak,
    bestStreak: run.bestStreak ?? 0,
    seconds: BLITZ_SECONDS,
    left: cardOf(left, run.stat, true),
    right: cardOf(right, run.stat, Boolean(run.finished)),
    out: Boolean(run.out),
    timedOut: Boolean(run.timedOut),
    finished: Boolean(run.finished),
    freeChances: run.freeChances ?? 0,
    secondChanceCost: SECOND_CHANCE_COST,
  };
}
