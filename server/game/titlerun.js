/**
 * Title Run — draft five franchise eras and simulate an IPL season.
 *
 * A single draft is playable all day; the first completed simulation of the
 * day pays out, so the mode can be replayed without farming the economy.
 */
import crypto from 'node:crypto';

export const SLOTS = [
  { key: 'opener', name: 'Opener Duo' },
  { key: 'middle', name: 'Middle-Order Engine' },
  { key: 'allrounder', name: 'All-Rounder Core' },
  { key: 'bowler', name: 'Lead Bowling Attack' },
  { key: 'captain', name: 'Captain & Dugout' },
];

export const ERA_POOL = [
  { team: 'CSK', year: '2011', label: 'CSK 2011', rating: 96, stars: 'Hussey · Raina · Dhoni · Ashwin' },
  { team: 'MI', year: '2020', label: 'MI 2020', rating: 98, stars: 'Rohit · SKY · Hardik · Bumrah' },
  { team: 'RCB', year: '2016', label: 'RCB 2016', rating: 94, stars: 'Kohli (973) · ABD · Gayle · Chahal' },
  { team: 'KKR', year: '2024', label: 'KKR 2024', rating: 95, stars: 'Narine · Salt · Russell · Starc' },
  { team: 'SRH', year: '2016', label: 'SRH 2016', rating: 93, stars: 'Warner · Dhawan · Bhuvi · Mustafizur' },
  { team: 'RR', year: '2008', label: 'RR 2008', rating: 91, stars: 'Watson · Yusuf · Smith · Warne' },
  { team: 'GT', year: '2022', label: 'GT 2022', rating: 92, stars: 'Gill · Hardik · Miller · Rashid' },
  { team: 'DC', year: '2020', label: 'DC 2020', rating: 90, stars: 'Dhawan · Iyer · Pant · Rabada' },
  { team: 'PBKS', year: '2014', label: 'KXIP 2014', rating: 91, stars: 'Maxwell · Miller · Sehwag · Sandeep' },
  { team: 'LSG', year: '2022', label: 'LSG 2022', rating: 88, stars: 'KL Rahul · QDK · Stoinis · Bishnoi' },
  { team: 'CSK', year: '2018', label: 'CSK 2018', rating: 92, stars: 'Watson · Rayudu · Dhoni · Jadeja' },
  { team: 'MI', year: '2013', label: 'MI 2013', rating: 90, stars: 'Sachin · Rohit · Pollard · Malinga' },
  { team: 'SRH', year: '2024', label: 'SRH 2024', rating: 93, stars: 'Head · Abhishek · Klaasen · Cummins' },
  { team: 'RCB', year: '2025', label: 'RCB 2025', rating: 94, stars: 'Kohli · Salt · Patidar · Siraj' },
];

export const MAX_REROLLS = 3;
const LEAGUE_MATCHES = 14;
const PLAYOFF_SPOTS = 4;

const randomEra = () => crypto.randomInt(0, ERA_POOL.length);

export function newTitleRun() {
  return {
    rerolls: MAX_REROLLS,
    current: randomEra(),
    slots: SLOTS.map((slot) => ({ key: slot.key, era: null })),
    results: null,
    status: 'drafting',
  };
}

export function spinReel(run) {
  if (run.results) return { error: 'Start a new draft to keep spinning.' };
  if (run.rerolls <= 0) return { error: 'No re-rolls left.' };
  if (run.status === 'spinning') return { error: 'The reel is already spinning.' };
  run.rerolls -= 1;
  run.current = randomEra();
  return { rerolls: run.rerolls, current: run.current };
}

export function assignSlot(run, slotIndex) {
  if (run.results) return { error: 'This draft is already simulated.' };
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= SLOTS.length) {
    return { error: 'No such squad slot.' };
  }
  if (run.slots[slotIndex].era) return { error: 'That slot is already locked in.' };
  if (!run.current && run.current !== 0) return { error: 'Spin the reel first.' };

  run.slots[slotIndex].era = run.current;
  const complete = run.slots.every((slot) => slot.era !== null);
  run.status = complete ? 'ready' : 'drafting';
  if (!complete) run.current = randomEra();
  return { slotIndex, complete };
}

export function simulateSeason(run) {
  if (run.results) return { error: 'This season has already been simulated.' };
  if (!run.slots.every((slot) => slot.era !== null)) return { error: 'Fill all five slots first.' };

  const ratings = run.slots.map((slot) => ERA_POOL[slot.era].rating);
  const average = Math.round(ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length);
  const winProbability = Math.min(0.88, Math.max(0.45, (average - 75) / 25));

  const rivals = ['CSK', 'MI', 'RCB', 'KKR', 'SRH', 'RR', 'GT', 'DC', 'PBKS', 'LSG'];
  const log = [];
  let wins = 0;
  for (let match = 1; match <= LEAGUE_MATCHES; match += 1) {
    const opponent = rivals[(match * 3) % rivals.length];
    const won = crypto.randomInt(0, 1000) / 1000 < winProbability;
    if (won) wins += 1;
    log.push({ match, opponent, won });
  }

  const qualified = wins >= 8;
  const wonFinal = qualified && crypto.randomInt(0, 1000) / 1000 < winProbability;

  run.results = {
    average,
    wins,
    losses: LEAGUE_MATCHES - wins,
    qualified,
    wonFinal,
    lostFinal: qualified && !wonFinal,
    log,
  };
  run.status = run.results.wonFinal ? 'champion' : qualified ? 'playoffs' : 'eliminated';
  return { results: run.results };
}

export function titleRunPayload(run) {
  return {
    rerolls: run.rerolls,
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
