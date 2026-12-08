/**
 * Title Run Dynasty — spin the reel to land on a real IPL franchise + season
 * (e.g. CSK 2011, MI 2020, RCB 2016), pick a cricketer from that actual squad,
 * build an 11-player Playing XI with Role Fit & Chemistry, and simulate a
 * 14-match IPL season + Playoffs.
 */
import crypto from 'node:crypto';
import { PLAYERS, SEASON_ROWS } from '../data/index.js';

export const SLOTS = [
  { key: 'opener1', name: 'Opener 1', roles: ['Batter', 'WK-Batter'] },
  { key: 'opener2', name: 'Opener 2', roles: ['Batter', 'WK-Batter'] },
  { key: 'no3', name: 'No. 3', roles: ['Batter', 'WK-Batter'] },
  { key: 'no4', name: 'No. 4', roles: ['Batter', 'WK-Batter', 'All-Rounder'] },
  { key: 'wk', name: 'Wicketkeeper', roles: ['WK-Batter'] },
  { key: 'finisher', name: 'Finisher', roles: ['Batter', 'All-Rounder', 'WK-Batter'] },
  { key: 'ar1', name: 'All-Rounder 1', roles: ['All-Rounder'] },
  { key: 'ar2', name: 'All-Rounder 2', roles: ['All-Rounder'] },
  { key: 'bowl1', name: 'Strike Bowler 1', roles: ['Bowler'] },
  { key: 'bowl2', name: 'Strike Bowler 2', roles: ['Bowler'] },
  { key: 'bowl3', name: 'Death Bowler 3', roles: ['Bowler'] },
];

export const MAX_REROLLS = 5;
const LEAGUE_MATCHES = 14;
const PLAYOFF_SPOTS = 4;

const CHAMPION_BY_YEAR = new Map(SEASON_ROWS.map((s) => [Number(s.season), s.champion]));

function parseStints(player) {
  const out = [];
  for (const entry of player.path || []) {
    const [yearsPart, teamPart] = entry.split(':').map((s) => s.trim());
    if (!yearsPart || !teamPart) continue;
    const nums = yearsPart.split(/[–-]/).map((n) => Number(n.trim()));
    const start = nums[0];
    const end = nums[1] ?? nums[0];
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
    for (let y = start; y <= end; y += 1) {
      out.push({ team: teamPart, year: y });
    }
  }
  if (!out.length) out.push({ team: player.currentTeam, year: player.debut });
  return out;
}

function basePlayerRating(player) {
  const runScore = Math.min(10, (player.runs || 0) / 650);
  const wktScore = Math.min(10, (player.wickets || 0) / 18);
  const expScore = Math.min(4, (player.matches || 0) / 60);
  const titleScore = Math.min(3, (player.titles || 0) * 0.6);
  const capScore = player.captain ? 1 : 0;
  return Math.min(97, Math.max(78, Math.round(74 + runScore + wktScore + expScore + titleScore + capScore)));
}

// Build index of real players per (team, year)
const TEAM_YEAR_MAP = new Map();
for (const player of PLAYERS) {
  const seenKey = new Set();
  for (const stint of parseStints(player)) {
    const key = `${stint.team}:${stint.year}`;
    if (seenKey.has(key)) continue;
    seenKey.add(key);
    if (!TEAM_YEAR_MAP.has(key)) {
      TEAM_YEAR_MAP.set(key, {
        team: stint.team,
        year: stint.year,
        champion: CHAMPION_BY_YEAR.get(stint.year) === stint.team,
        players: [],
      });
    }
    const champion = CHAMPION_BY_YEAR.get(stint.year) === stint.team;
    TEAM_YEAR_MAP.get(key).players.push({
      playerId: player.id,
      name: player.name,
      country: player.country,
      role: player.role,
      team: stint.team,
      year: stint.year,
      label: `${stint.team} ${stint.year}`,
      champion,
      rating: Math.min(99, basePlayerRating(player) + (champion ? 2 : 0)),
      matches: player.matches,
      runs: player.runs,
      wickets: player.wickets,
      sixes: player.sixes ?? 0,
    });
  }
}

const TEAM_YEAR_POOL = [...TEAM_YEAR_MAP.values()].filter((entry) => entry.players.length >= 2);

function drawReelStop(excludeIds = new Set(), prevLabel = null, rng = null) {
  const rand = rng || ((n) => crypto.randomInt(0, n));
  const eligible = TEAM_YEAR_POOL.filter(
    (entry) =>
      `${entry.team} ${entry.year}` !== prevLabel &&
      entry.players.some((p) => !excludeIds.has(p.playerId)),
  );
  const source = eligible.length ? eligible : TEAM_YEAR_POOL;
  const picked = source[rand(source.length)];

  const available = picked.players.filter((p) => !excludeIds.has(p.playerId));
  const pool = available.length ? available : picked.players;
  const sorted = [...pool].sort((a, b) => b.rating - a.rating);
  const first = sorted[0];
  const second = sorted.find((p) => p.playerId !== first.playerId && p.role !== first.role) || sorted[1];
  const third = sorted.find((p) => p.playerId !== first.playerId && p.playerId !== second?.playerId) || sorted[2];
  const candidates = [first, second, third].filter(Boolean);

  return {
    team: picked.team,
    year: picked.year,
    label: `${picked.team} ${picked.year}`,
    champion: picked.champion,
    candidates,
  };
}

function makeSeededRand(seed) {
  let state = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    state ^= seed.charCodeAt(i);
    state = Math.imul(state, 16777619);
  }
  return (n) => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state % n;
  };
}

function draftedPlayerIds(run) {
  const ids = new Set(run.slots.map((s) => s.card?.playerId).filter(Boolean));
  if (run.impactPlayer?.playerId) ids.add(run.impactPlayer.playerId);
  return ids;
}

export function newTitleRun(options = {}) {
  const seed = options.seed ? String(options.seed).slice(0, 32) : null;
  const rng = seed ? makeSeededRand(`${seed}:0`) : null;
  return {
    rerolls: MAX_REROLLS,
    wildcards: { reroll: true, scout: true, swap: true },
    revealed: false,
    seed,
    spinCount: 0,
    current: drawReelStop(new Set(), null, rng),
    captainSlot: 0,
    impactPlayer: null,
    slots: SLOTS.map((slot) => ({ key: slot.key, card: null })),
    results: null,
    status: 'drafting',
  };
}

export function computeSquadMetrics(run) {
  const filled = run.slots
    .map((slot, index) => (slot.card ? { index, slotDef: SLOTS[index], card: slot.card } : null))
    .filter(Boolean);

  if (!filled.length) {
    return {
      baseOvr: 0,
      fitBonus: 0,
      chemistryBonus: 0,
      captainBonus: 0,
      totalOvr: 0,
      chemistryPairs: [],
      fitCount: 0,
    };
  }

  let fitCount = 0;
  for (const item of filled) {
    if (item.slotDef.roles.includes(item.card.role)) fitCount += 1;
  }
  const fitBonus = Math.min(5, Math.floor(fitCount / 2));

  const teamCounts = new Map();
  for (const item of filled) {
    teamCounts.set(item.card.team, (teamCounts.get(item.card.team) ?? 0) + 1);
  }
  const chemistryPairs = [...teamCounts.entries()]
    .filter(([, count]) => count >= 2)
    .map(([team, count]) => ({ team, count }));

  const chemistryBonus = Math.min(6, chemistryPairs.reduce((sum, p) => sum + (p.count - 1), 0));
  const captainSlot = run.captainSlot ?? 0;
  const captainBonus = run.slots[captainSlot]?.card ? 1 : 0;
  const impactBonus = run.impactPlayer ? 2 : 0;
  const totalSixes = filled.reduce(
    (sum, item) => sum + (item.card.sixes ?? 0) * (item.index === captainSlot ? 2 : 1),
    0,
  );
  const champCount = filled.filter((item) => item.card.champion).length;
  const synergies = [
    ...chemistryPairs.filter((p) => p.count >= 3).map((p) => `${p.team} Core (${p.count})`),
    ...(champCount >= 5 ? [`Champions Pedigree (${champCount})`] : []),
    ...(totalSixes >= 1111 ? ['1111+ Sixes Powerhouse'] : []),
  ];

  const baseOvr = Math.round(filled.reduce((sum, item) => sum + item.card.rating, 0) / filled.length);
  const totalOvr = Math.min(99, baseOvr + fitBonus + chemistryBonus + captainBonus + impactBonus);

  return {
    baseOvr,
    fitBonus,
    chemistryBonus,
    captainBonus,
    impactBonus,
    totalOvr,
    totalSixes,
    chemistryPairs,
    synergies,
    fitCount,
  };
}

function nextStop(run) {
  run.spinCount = (run.spinCount ?? 0) + 1;
  run.revealed = false;
  const rng = run.seed ? makeSeededRand(`${run.seed}:${run.spinCount}`) : null;
  return drawReelStop(draftedPlayerIds(run), run.current?.label, rng);
}

export function spinReel(run) {
  if (run.results) return { error: 'Start a new draft to keep spinning.' };
  if (run.rerolls <= 0) return { error: 'No re-rolls left.' };
  run.rerolls -= 1;
  run.current = nextStop(run);
  return { rerolls: run.rerolls, current: run.current };
}

export function useWildcard(run, kind, slotIndex = null) {
  if (run.results) return { error: 'This season is already simulated.' };
  run.wildcards = run.wildcards || { reroll: true, scout: true, swap: true };
  if (!['reroll', 'scout', 'swap'].includes(kind)) return { error: 'Unknown wildcard.' };
  if (!run.wildcards[kind]) return { error: `The ${kind} wildcard is already used.` };

  if (kind === 'reroll') {
    if (!run.current) return { error: 'No active reel offer to reroll.' };
    run.wildcards.reroll = false;
    run.current = nextStop(run);
    return { kind, current: run.current };
  }
  if (kind === 'scout') {
    if (!run.current) return { error: 'No active reel offer to scout.' };
    run.wildcards.scout = false;
    run.revealed = true;
    return { kind, revealed: true };
  }
  // swap
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= SLOTS.length) {
    return { error: 'Pick a drafted slot to swap out.' };
  }
  if (!run.slots[slotIndex]?.card) return { error: 'That slot is empty.' };
  run.wildcards.swap = false;
  run.slots[slotIndex].card = null;
  run.status = 'drafting';
  if (!run.current) run.current = nextStop(run);
  return { kind, slotIndex };
}

export function draftImpactPlayer(run) {
  if (run.results) return { error: 'This season is already simulated.' };
  if (run.impactPlayer) return { error: 'Impact Player already drafted.' };
  const stop = drawReelStop(draftedPlayerIds(run), run.current?.label);
  const pick = stop.candidates[0];
  if (!pick) return { error: 'No Impact Player available.' };
  run.impactPlayer = pick;
  return { impactPlayer: pick };
}

export function setCaptainSlot(run, slotIndex) {
  if (run.results) return { error: 'This season is already simulated.' };
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= SLOTS.length) {
    return { error: 'No such squad slot.' };
  }
  run.captainSlot = slotIndex;
  return { captainSlot: slotIndex };
}

export function assignSlot(run, slotIndex, playerId = null) {
  if (run.results) return { error: 'This draft is already simulated.' };
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= SLOTS.length) {
    return { error: 'No such squad slot.' };
  }
  if (run.slots[slotIndex].card) return { error: 'That slot is already locked in.' };
  if (!run.current || !run.current.candidates?.length) return { error: 'Spin the reel first.' };

  const chosen = playerId
    ? run.current.candidates.find((c) => c.playerId === playerId)
    : run.current.candidates[0];
  if (!chosen) return { error: 'Pick one of the players from the landed team & year.' };

  const drafted = draftedPlayerIds(run);
  if (drafted.has(chosen.playerId)) {
    return { error: `${chosen.name} is already in your Playing XI.` };
  }

  run.slots[slotIndex].card = chosen;
  drafted.add(chosen.playerId);

  const complete = run.slots.every((slot) => slot.card !== null);
  run.status = complete ? 'ready' : 'drafting';
  run.current = complete ? null : nextStop(run);
  return { slotIndex, complete };
}

const PITCHES = ['Chinnaswamy Flat', 'Chepauk Spin', 'Wankhede Bounce', 'Eden Seam'];

function simT20Match(winProb, pitch = null) {
  const superOver = crypto.randomInt(0, 20) === 0;
  const won = crypto.randomInt(0, 1000) / 1000 < winProb;
  const baseRuns = 165 + crypto.randomInt(0, 48);
  const diff = superOver ? 0 : 4 + crypto.randomInt(0, 32);
  const myScore = won ? baseRuns : Math.max(120, baseRuns - diff);
  const oppScore = won ? Math.max(120, baseRuns - diff) : baseRuns;
  const myWkts = crypto.randomInt(2, 9);
  const oppWkts = crypto.randomInt(3, 10);
  const margin = superOver
    ? won
      ? 'Won in Super Over!'
      : 'Lost in Super Over'
    : won
      ? `Won by ${myScore - oppScore} runs`
      : `Lost by ${oppScore - myScore} runs`;
  return {
    won,
    superOver,
    pitch: pitch ?? PITCHES[crypto.randomInt(0, PITCHES.length)],
    myScore: `${myScore}/${myWkts}`,
    oppScore: `${oppScore}/${oppWkts}`,
    runDiff: myScore - oppScore,
    margin,
  };
}

export function simulateSeason(run) {
  if (run.results) return { error: 'This season has already been simulated.' };
  if (!run.slots.every((slot) => slot.card !== null)) return { error: 'Fill all 11 Playing XI slots first.' };

  const metrics = computeSquadMetrics(run);
  const average = metrics.totalOvr;
  const winProbability = Math.min(0.88, Math.max(0.45, (average - 75) / 25));

  const rivals = ['CSK', 'MI', 'RCB', 'KKR', 'SRH', 'RR', 'GT', 'DC', 'PBKS', 'LSG'];
  const log = [];
  let wins = 0;
  let totalRunDiff = 0;

  for (let match = 1; match <= LEAGUE_MATCHES; match += 1) {
    const opponent = rivals[(match * 3) % rivals.length];
    const sim = simT20Match(winProbability);
    if (sim.won) wins += 1;
    totalRunDiff += sim.runDiff;
    log.push({
      match,
      opponent,
      won: sim.won,
      superOver: sim.superOver,
      pitch: sim.pitch,
      myScore: sim.myScore,
      oppScore: sim.oppScore,
      margin: sim.margin,
    });
  }

  const nrr = Number((totalRunDiff / (LEAGUE_MATCHES * 20)).toFixed(2));
  const qualified = wins >= 8;
  const tableRank = qualified ? Math.max(1, 5 - Math.floor((wins - 7) / 2)) : Math.min(10, 5 + (8 - wins));

  let playoffs = null;
  let wonFinal = false;

  if (qualified) {
    const q1Opp = rivals[crypto.randomInt(0, rivals.length)];
    const q1Sim = simT20Match(winProbability);
    const q2Opp = rivals[(rivals.indexOf(q1Opp) + 2) % rivals.length];
    const q2Sim = q1Sim.won ? null : simT20Match(winProbability);
    const reachedFinal = q1Sim.won || Boolean(q2Sim?.won);
    const finalOpp = rivals[(rivals.indexOf(q1Opp) + 4) % rivals.length];
    const finalSim = reachedFinal ? simT20Match(winProbability) : null;
    wonFinal = Boolean(finalSim?.won);

    const mvpSlot = run.slots.reduce((best, cur) =>
      cur.card.rating > best.card.rating ? cur : best,
    );

    playoffs = {
      q1: { opponent: q1Opp, ...q1Sim },
      q2: q2Sim ? { opponent: q2Opp, ...q2Sim } : null,
      final: finalSim ? { opponent: finalOpp, ...finalSim } : null,
      mvp: `${mvpSlot.card.name} (${mvpSlot.card.label})`,
    };
  }

  run.results = {
    average,
    baseOvr: metrics.baseOvr,
    fitBonus: metrics.fitBonus,
    chemistryBonus: metrics.chemistryBonus,
    wins,
    losses: LEAGUE_MATCHES - wins,
    points: wins * 2,
    nrr,
    tableRank,
    qualified,
    wonFinal,
    lostFinal: qualified && !wonFinal,
    log,
    playoffs,
  };
  run.status = run.results.wonFinal ? 'champion' : qualified ? 'playoffs' : 'eliminated';
  return { results: run.results };
}

function sanitizeCard(card, reveal = false) {
  if (!card) return null;
  if (reveal) return card;
  const { rating: _rating, sixes: _sixes, ...rest } = card;
  return rest;
}

export function titleRunPayload(run) {
  const metrics = computeSquadMetrics(run);
  const revealCurrent = Boolean(run.revealed || run.results);
  const revealLineup = Boolean(run.results);
  return {
    rerolls: run.rerolls,
    wildcards: run.wildcards ?? { reroll: true, scout: true, swap: true },
    revealed: Boolean(run.revealed),
    seed: run.seed ?? null,
    captainSlot: run.captainSlot ?? 0,
    impactPlayer: sanitizeCard(run.impactPlayer, revealLineup),
    metrics: {
      fitCount: metrics.fitCount,
      chemistryPairs: metrics.chemistryPairs,
      synergies: metrics.synergies,
      totalSixes: revealLineup ? metrics.totalSixes : null,
      impactBonus: metrics.impactBonus,
    },
    current: run.current
      ? {
          ...run.current,
          candidates: (run.current.candidates || []).slice(0, 3).map((c) => sanitizeCard(c, revealCurrent)),
        }
      : null,
    slots: run.slots.map((slot, index) => ({
      key: slot.key,
      name: SLOTS[index].name,
      roles: SLOTS[index].roles,
      card: sanitizeCard(slot.card, revealLineup),
    })),
    results: run.results,
    status: run.status,
    playoffSpots: PLAYOFF_SPOTS,
    leagueMatches: LEAGUE_MATCHES,
  };
}
