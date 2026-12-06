/**
 * Title Run Dynasty — powered by MongoDB PlayerSeason ratings & a 3-phase
 * T20 scorecard simulation engine (Powerplay, Middle Overs, Death Overs).
 */
import crypto from 'node:crypto';
import { PLAYER_BY_ID, PLAYER_SEASONS, SEASON_ROWS } from '../data/index.js';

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

const VENUES = [
  { name: 'Wankhede Stadium, Mumbai', pitch: 'Pace & Chase', runBoost: 8 },
  { name: 'M. Chinnaswamy Stadium, Bengaluru', pitch: 'Batting Paradise', runBoost: 14 },
  { name: 'MA Chidambaram Stadium, Chennai', pitch: 'Spin Grip', runBoost: -6 },
  { name: 'Eden Gardens, Kolkata', pitch: 'True Bounce', runBoost: 6 },
  { name: 'Narendra Modi Stadium, Ahmedabad', pitch: 'Balanced', runBoost: 4 },
  { name: 'Rajiv Gandhi Intl Stadium, Hyderabad', pitch: 'Flat Deck', runBoost: 10 },
  { name: 'Sawai Mansingh Stadium, Jaipur', pitch: 'Tactical', runBoost: 0 },
];

const TEAM_YEAR_POOL = [];

export function initTitleRunPool() {
  const map = new Map();
  for (const ps of PLAYER_SEASONS) {
    const p = PLAYER_BY_ID.get(ps.playerId);
    if (!p) continue;
    const key = `${ps.team}:${ps.season}`;
    if (!map.has(key)) {
      map.set(key, {
        team: ps.team,
        year: ps.season,
        champion: Boolean(ps.isChampion),
        players: [],
      });
    }
    map.get(key).players.push({
      playerId: p.id,
      name: p.name,
      country: p.country,
      role: p.role,
      team: ps.team,
      year: ps.season,
      label: `${ps.team} ${ps.season}`,
      champion: Boolean(ps.isChampion),
      isOrangeCap: Boolean(ps.isOrangeCap),
      isPurpleCap: Boolean(ps.isPurpleCap),
      rating: ps.rating,
      matches: p.matches,
      runs: p.runs,
      wickets: p.wickets,
    });
  }

  TEAM_YEAR_POOL.length = 0;
  for (const entry of map.values()) {
    if (entry.players.length >= 2) TEAM_YEAR_POOL.push(entry);
  }
}

function drawReelStop(excludeIds = new Set(), prevLabel = null) {
  const eligible = TEAM_YEAR_POOL.filter(
    (entry) =>
      `${entry.team} ${entry.year}` !== prevLabel &&
      entry.players.some((p) => !excludeIds.has(p.playerId)),
  );
  const source = eligible.length ? eligible : TEAM_YEAR_POOL;
  const picked = source[crypto.randomInt(0, source.length)];

  const available = picked.players.filter((p) => !excludeIds.has(p.playerId));
  const pool = available.length ? available : picked.players;
  const sorted = [...pool].sort((a, b) => b.rating - a.rating);
  const first = sorted[0];
  const second = sorted.find((p) => p.playerId !== first.playerId && p.role !== first.role) || sorted[1];
  const candidates = second ? [first, second] : [first];

  return {
    team: picked.team,
    year: picked.year,
    label: `${picked.team} ${picked.year}`,
    champion: picked.champion,
    candidates,
  };
}

function draftedPlayerIds(run) {
  return new Set(run.slots.map((s) => s.card?.playerId).filter(Boolean));
}

export function newTitleRun() {
  return {
    rerolls: MAX_REROLLS,
    current: drawReelStop(),
    captainSlot: 0,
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

  const baseOvr = Math.round(filled.reduce((sum, item) => sum + item.card.rating, 0) / filled.length);
  const totalOvr = Math.min(99, baseOvr + fitBonus + chemistryBonus + captainBonus);

  return { baseOvr, fitBonus, chemistryBonus, captainBonus, totalOvr, chemistryPairs, fitCount };
}

export function spinReel(run) {
  if (run.results) return { error: 'Start a new draft to keep spinning.' };
  if (run.rerolls <= 0) return { error: 'No re-rolls left.' };
  run.rerolls -= 1;
  run.current = drawReelStop(draftedPlayerIds(run), run.current?.label);
  return { rerolls: run.rerolls, current: run.current };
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
  run.current = complete ? null : drawReelStop(drafted, run.current.label);
  return { slotIndex, complete };
}

function simPhaseMatch(run, metrics, opponent, matchIdx) {
  const venue = VENUES[(matchIdx + crypto.randomInt(0, VENUES.length)) % VENUES.length];
  const slots = run.slots.map((s) => s.card);

  const ppBat = (slots[0].rating + slots[1].rating + slots[2].rating) / 3;
  const midBat = (slots[3].rating + slots[4].rating + slots[6].rating + slots[7].rating) / 4;
  const deathBat = (slots[5].rating + slots[6].rating + slots[7].rating) / 3;
  const bowlAvg = (slots[8].rating + slots[9].rating + slots[10].rating) / 3;

  const bonus = metrics.fitBonus + metrics.chemistryBonus + metrics.captainBonus;

  const ppRuns = Math.max(34, Math.round(42 + (ppBat - 75) * 0.7 + venue.runBoost * 0.3 + crypto.randomInt(-8, 16)));
  const ppWkts = crypto.randomInt(0, 3);

  const midRuns = Math.max(52, Math.round(62 + (midBat - 75) * 0.8 + bonus * 0.7 + venue.runBoost * 0.4 + crypto.randomInt(-10, 18)));
  const midWkts = crypto.randomInt(1, 4);

  const deathRuns = Math.max(36, Math.round(45 + (deathBat - 75) * 0.75 + bonus * 0.6 + venue.runBoost * 0.3 + crypto.randomInt(-8, 18)));
  const deathWkts = crypto.randomInt(0, 4);

  const myTotal = ppRuns + midRuns + deathRuns;
  const myWkts = Math.min(10, ppWkts + midWkts + deathWkts);

  // Opponent target adjusted by our bowling strength
  const oppBase = 166 + venue.runBoost - Math.round((bowlAvg - 80) * 0.75) - Math.round(bonus * 0.8);
  const oppTotal = Math.max(122, oppBase + crypto.randomInt(-22, 26));
  const oppWkts = Math.min(10, Math.max(3, 5 + Math.round((bowlAvg - 80) / 5) + crypto.randomInt(-2, 4)));

  const won = myTotal > oppTotal || (myTotal === oppTotal && metrics.totalOvr >= 85);
  const diff = Math.abs(myTotal - oppTotal);
  const margin = diff === 0 ? (won ? 'Won Super Over' : 'Lost Super Over') : won ? `Won by ${diff} runs` : `Lost by ${diff} runs`;

  // Pick Top Batter (weighted toward top 6 + all-rounders)
  const batters = slots.slice(0, 8);
  const topBatCard = batters[crypto.randomInt(0, 5)] || batters[0];
  const topBatRuns = Math.min(myTotal - 20, Math.max(24, Math.round(myTotal * (0.26 + crypto.randomInt(0, 14) / 100))));
  const topBatBalls = Math.max(14, Math.round(topBatRuns / (1.35 + crypto.randomInt(0, 45) / 100)));

  // Pick Top Bowler (weighted toward bowlers + all-rounders)
  const bowlers = slots.slice(6, 11);
  const topBowlCard = bowlers[crypto.randomInt(0, bowlers.length)];
  const topBowlWkts = Math.min(oppWkts, Math.max(1, crypto.randomInt(1, 5)));
  const topBowlRuns = Math.max(14, Math.round(oppTotal * 0.16) + crypto.randomInt(-5, 9));

  const potm = topBatRuns >= 55 || topBowlWkts < 3 ? `${topBatCard.name} (${topBatRuns} off ${topBatBalls})` : `${topBowlCard.name} (${topBowlWkts}/${topBowlRuns})`;

  return {
    opponent,
    venue: venue.name,
    pitch: venue.pitch,
    won,
    myScore: `${myTotal}/${myWkts}`,
    oppScore: `${oppTotal}/${oppWkts}`,
    runDiff: myTotal - oppTotal,
    margin,
    phases: {
      pp: `${ppRuns}/${ppWkts}`,
      mid: `${midRuns}/${midWkts}`,
      death: `${deathRuns}/${deathWkts}`,
    },
    topBatter: { playerId: topBatCard.playerId, name: topBatCard.name, runs: topBatRuns, balls: topBatBalls },
    topBowler: { playerId: topBowlCard.playerId, name: topBowlCard.name, wickets: topBowlWkts, runs: topBowlRuns },
    potm,
  };
}

export function simulateSeason(run) {
  if (run.results) return { error: 'This season has already been simulated.' };
  if (!run.slots.every((slot) => slot.card !== null)) return { error: 'Fill all 11 Playing XI slots first.' };

  const metrics = computeSquadMetrics(run);
  const rivals = ['CSK', 'MI', 'RCB', 'KKR', 'SRH', 'RR', 'GT', 'DC', 'PBKS', 'LSG'];
  const log = [];
  let wins = 0;
  let totalRunDiff = 0;

  const runTallies = new Map();
  const wktTallies = new Map();

  const trackLeaders = (sim) => {
    runTallies.set(sim.topBatter.name, (runTallies.get(sim.topBatter.name) ?? 0) + sim.topBatter.runs);
    wktTallies.set(sim.topBowler.name, (wktTallies.get(sim.topBowler.name) ?? 0) + sim.topBowler.wickets);
  };

  for (let match = 1; match <= LEAGUE_MATCHES; match += 1) {
    const opponent = rivals[(match * 3) % rivals.length];
    const sim = simPhaseMatch(run, metrics, opponent, match);
    if (sim.won) wins += 1;
    totalRunDiff += sim.runDiff;
    trackLeaders(sim);
    log.push({ match, ...sim });
  }

  const nrr = Number((totalRunDiff / (LEAGUE_MATCHES * 20)).toFixed(2));
  const qualified = wins >= 8;
  const tableRank = qualified ? Math.max(1, 5 - Math.floor((wins - 7) / 2)) : Math.min(10, 5 + (8 - wins));

  let playoffs = null;
  let wonFinal = false;

  if (qualified) {
    const q1Opp = rivals[crypto.randomInt(0, rivals.length)];
    const q1Sim = simPhaseMatch(run, metrics, q1Opp, 15);
    trackLeaders(q1Sim);

    const q2Opp = rivals[(rivals.indexOf(q1Opp) + 2) % rivals.length];
    const q2Sim = q1Sim.won ? null : simPhaseMatch(run, metrics, q2Opp, 16);
    if (q2Sim) trackLeaders(q2Sim);

    const reachedFinal = q1Sim.won || Boolean(q2Sim?.won);
    const finalOpp = rivals[(rivals.indexOf(q1Opp) + 4) % rivals.length];
    const finalSim = reachedFinal ? simPhaseMatch(run, metrics, finalOpp, 17) : null;
    if (finalSim) trackLeaders(finalSim);
    wonFinal = Boolean(finalSim?.won);

    const mvpSlot = run.slots.reduce((best, cur) => (cur.card.rating > best.card.rating ? cur : best));

    playoffs = {
      q1: q1Sim,
      q2: q2Sim,
      final: finalSim,
      mvp: `${mvpSlot.card.name} (${mvpSlot.card.label})`,
    };
  }

  const orangeEntry = [...runTallies.entries()].sort((a, b) => b[1] - a[1])[0];
  const purpleEntry = [...wktTallies.entries()].sort((a, b) => b[1] - a[1])[0];

  run.results = {
    average: metrics.totalOvr,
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
    orangeCap: orangeEntry ? { name: orangeEntry[0], runs: orangeEntry[1] } : null,
    purpleCap: purpleEntry ? { name: purpleEntry[0], wickets: purpleEntry[1] } : null,
    log,
    playoffs,
  };
  run.status = run.results.wonFinal ? 'champion' : qualified ? 'playoffs' : 'eliminated';
  return { results: run.results };
}

function sanitizeCard(card) {
  if (!card) return null;
  const { rating: _rating, ...rest } = card;
  return rest;
}

export function titleRunPayload(run) {
  const metrics = computeSquadMetrics(run);
  return {
    rerolls: run.rerolls,
    captainSlot: run.captainSlot ?? 0,
    metrics: {
      fitCount: metrics.fitCount,
      chemistryPairs: metrics.chemistryPairs,
    },
    current: run.current
      ? {
          ...run.current,
          candidates: (run.current.candidates || []).slice(0, 2).map(sanitizeCard),
        }
      : null,
    slots: run.slots.map((slot, index) => ({
      key: slot.key,
      name: SLOTS[index].name,
      roles: SLOTS[index].roles,
      card: sanitizeCard(slot.card),
    })),
    results: run.results,
    status: run.status,
    playoffSpots: PLAYOFF_SPOTS,
    leagueMatches: LEAGUE_MATCHES,
  };
}
