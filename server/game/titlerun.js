/**
 * Title Run Dynasty — draft five franchise eras, pick your captain, build
 * franchise chemistry, and simulate a 14-match IPL season + playoffs.
 */
import crypto from 'node:crypto';

export const SLOTS = [
  { key: 'opener', name: 'Opener Duo' },
  { key: 'middle', name: 'Middle-Order Engine' },
  { key: 'allrounder', name: 'All-Rounder Core' },
  { key: 'bowler', name: 'Lead Bowling Attack' },
  { key: 'captain', name: 'Finisher & Dugout' },
];

export const ERA_POOL = [
  { team: 'CSK', year: '2011', label: 'CSK 2011', rating: 96, champion: true, stars: 'Hussey · Raina · Dhoni · Ashwin' },
  { team: 'MI', year: '2020', label: 'MI 2020', rating: 98, champion: true, stars: 'Rohit · SKY · Hardik · Bumrah' },
  { team: 'RCB', year: '2016', label: 'RCB 2016', rating: 94, champion: false, stars: 'Kohli (973) · ABD · Gayle · Chahal' },
  { team: 'KKR', year: '2024', label: 'KKR 2024', rating: 95, champion: true, stars: 'Narine · Salt · Russell · Starc' },
  { team: 'SRH', year: '2016', label: 'SRH 2016', rating: 93, champion: true, stars: 'Warner · Dhawan · Bhuvi · Mustafizur' },
  { team: 'RR', year: '2008', label: 'RR 2008', rating: 91, champion: true, stars: 'Watson · Yusuf · Smith · Warne' },
  { team: 'GT', year: '2022', label: 'GT 2022', rating: 92, champion: true, stars: 'Gill · Hardik · Miller · Rashid' },
  { team: 'DC', year: '2020', label: 'DC 2020', rating: 90, champion: false, stars: 'Dhawan · Iyer · Pant · Rabada' },
  { team: 'PBKS', year: '2014', label: 'KXIP 2014', rating: 91, champion: false, stars: 'Maxwell · Miller · Sehwag · Sandeep' },
  { team: 'LSG', year: '2022', label: 'LSG 2022', rating: 88, champion: false, stars: 'KL Rahul · QDK · Stoinis · Bishnoi' },
  { team: 'CSK', year: '2018', label: 'CSK 2018', rating: 92, champion: true, stars: 'Watson · Rayudu · Dhoni · Jadeja' },
  { team: 'MI', year: '2013', label: 'MI 2013', rating: 90, champion: true, stars: 'Sachin · Rohit · Pollard · Malinga' },
  { team: 'SRH', year: '2024', label: 'SRH 2024', rating: 93, champion: false, stars: 'Head · Abhishek · Klaasen · Cummins' },
  { team: 'RCB', year: '2025', label: 'RCB 2025', rating: 94, champion: true, stars: 'Kohli · Salt · Patidar · Hazlewood' },
  { team: 'KKR', year: '2012', label: 'KKR 2012', rating: 91, champion: true, stars: 'Gambhir · Kallis · Narine · Balaji' },
  { team: 'RR', year: '2022', label: 'RR 2022', rating: 90, champion: false, stars: 'Buttler (863) · Samson · Chahal · Boult' },
];

export const MAX_REROLLS = 3;
const LEAGUE_MATCHES = 14;
const PLAYOFF_SPOTS = 4;

const randomEra = () => crypto.randomInt(0, ERA_POOL.length);

export function newTitleRun() {
  return {
    rerolls: MAX_REROLLS,
    current: randomEra(),
    captainSlot: 4,
    slots: SLOTS.map((slot) => ({ key: slot.key, era: null })),
    results: null,
    status: 'drafting',
  };
}

export function computeSquadMetrics(run) {
  const filled = run.slots
    .map((slot, index) => (slot.era !== null ? { index, era: ERA_POOL[slot.era] } : null))
    .filter(Boolean);

  if (!filled.length) {
    return { baseOvr: 0, chemistryBonus: 0, captainBonus: 0, totalOvr: 0, chemistryPairs: [] };
  }

  const teamCounts = new Map();
  for (const item of filled) {
    teamCounts.set(item.era.team, (teamCounts.get(item.era.team) ?? 0) + 1);
  }
  const chemistryPairs = [...teamCounts.entries()]
    .filter(([, count]) => count >= 2)
    .map(([team, count]) => ({ team, count }));

  const chemistryBonus = chemistryPairs.reduce((sum, p) => sum + (p.count - 1) * 2, 0);
  const captainSlot = run.captainSlot ?? 4;
  const captainFilled = run.slots[captainSlot]?.era !== null;
  const captainBonus = captainFilled ? 1 : 0; // +1 squad OVR equivalent (+4 to captain slot)

  const baseOvr = Math.round(filled.reduce((sum, item) => sum + item.era.rating, 0) / filled.length);
  const totalOvr = Math.min(99, baseOvr + chemistryBonus + captainBonus);

  return { baseOvr, chemistryBonus, captainBonus, totalOvr, chemistryPairs };
}

export function spinReel(run) {
  if (run.results) return { error: 'Start a new draft to keep spinning.' };
  if (run.rerolls <= 0) return { error: 'No re-rolls left.' };
  if (run.status === 'spinning') return { error: 'The reel is already spinning.' };
  run.rerolls -= 1;
  let next = randomEra();
  if (ERA_POOL.length > 1 && next === run.current) {
    next = (next + 1) % ERA_POOL.length;
  }
  run.current = next;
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

export function assignSlot(run, slotIndex) {
  if (run.results) return { error: 'This draft is already simulated.' };
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= SLOTS.length) {
    return { error: 'No such squad slot.' };
  }
  if (run.slots[slotIndex].era !== null) return { error: 'That slot is already locked in.' };
  if (!run.current && run.current !== 0) return { error: 'Spin the reel first.' };

  run.slots[slotIndex].era = run.current;
  const complete = run.slots.every((slot) => slot.era !== null);
  run.status = complete ? 'ready' : 'drafting';
  if (!complete) run.current = randomEra();
  return { slotIndex, complete };
}

function simT20Match(winProb) {
  const won = crypto.randomInt(0, 1000) / 1000 < winProb;
  const baseRuns = 165 + crypto.randomInt(0, 48);
  const diff = 4 + crypto.randomInt(0, 32);
  const myScore = won ? baseRuns : Math.max(120, baseRuns - diff);
  const oppScore = won ? Math.max(120, baseRuns - diff) : baseRuns;
  const myWkts = crypto.randomInt(2, 9);
  const oppWkts = crypto.randomInt(3, 10);
  const margin = won ? `Won by ${myScore - oppScore} runs` : `Lost by ${oppScore - myScore} runs`;
  return {
    won,
    myScore: `${myScore}/${myWkts}`,
    oppScore: `${oppScore}/${oppWkts}`,
    runDiff: myScore - oppScore,
    margin,
  };
}

export function simulateSeason(run) {
  if (run.results) return { error: 'This season has already been simulated.' };
  if (!run.slots.every((slot) => slot.era !== null)) return { error: 'Fill all five slots first.' };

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
      ERA_POOL[cur.era].rating > ERA_POOL[best.era].rating ? cur : best,
    );

    playoffs = {
      q1: { opponent: q1Opp, ...q1Sim },
      q2: q2Sim ? { opponent: q2Opp, ...q2Sim } : null,
      final: finalSim ? { opponent: finalOpp, ...finalSim } : null,
      mvp: ERA_POOL[mvpSlot.era].label,
    };
  }

  run.results = {
    average,
    baseOvr: metrics.baseOvr,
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

export function titleRunPayload(run) {
  const metrics = computeSquadMetrics(run);
  return {
    rerolls: run.rerolls,
    captainSlot: run.captainSlot ?? 4,
    metrics,
    current: run.current === null ? null : ERA_POOL[run.current],
    slots: run.slots.map((slot, index) => ({
      key: slot.key,
      name: SLOTS[index].name,
      era: slot.era === null ? null : ERA_POOL[slot.era],
    })),
    results: run.results,
    status: run.status,
    playoffSpots: PLAYOFF_SPOTS,
    leagueMatches: LEAGUE_MATCHES,
  };
}
