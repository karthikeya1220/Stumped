#!/usr/bin/env node
/**
 * Builds DUGOUTDLE's game data from the official Cricsheet IPL ball-by-ball
 * dataset (the same source Kaggle's "IPL Complete Dataset" is built from).
 *
 *   curl -O https://cricsheet.org/downloads/ipl_json.zip
 *   unzip ipl_json.zip -d .data/ipl
 *   node scripts/build-dataset.mjs --data .data/ipl [--report]
 *
 * Writes:
 *   server/data/players.json  — curated roster with derived career aggregates
 *   server/data/seasons.json  — champions + season leaders + records
 *   server/data/trivia.json   — fact-checked trivia bank generated from the data
 *
 * The generated files are committed, so the game runs without the dataset.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROSTER } from './roster.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const dataDir = args.includes('--data') ? args[args.indexOf('--data') + 1] : path.join(ROOT, '.data/ipl');
const report = args.includes('--report');

if (!fs.existsSync(dataDir)) {
  console.error(`Dataset directory not found: ${dataDir}`);
  console.error('Download it with:  curl -O https://cricsheet.org/downloads/ipl_json.zip && unzip ipl_json.zip -d .data/ipl');
  process.exit(1);
}

const FRANCHISE = {
  'Chennai Super Kings': { code: 'CSK', dot: '#FACC15' },
  'Mumbai Indians': { code: 'MI', dot: '#3B82F6' },
  'Royal Challengers Bangalore': { code: 'RCB', dot: '#EF4444' },
  'Royal Challengers Bengaluru': { code: 'RCB', dot: '#EF4444' },
  'Kolkata Knight Riders': { code: 'KKR', dot: '#A855F7' },
  'Sunrisers Hyderabad': { code: 'SRH', dot: '#F97316' },
  'Delhi Daredevils': { code: 'DC', dot: '#38BDF8' },
  'Delhi Capitals': { code: 'DC', dot: '#38BDF8' },
  'Rajasthan Royals': { code: 'RR', dot: '#F472B6' },
  'Kings XI Punjab': { code: 'PBKS', dot: '#FB7185' },
  'Punjab Kings': { code: 'PBKS', dot: '#FB7185' },
  'Gujarat Titans': { code: 'GT', dot: '#2DD4BF' },
  'Lucknow Super Giants': { code: 'LSG', dot: '#60A5FA' },
  'Deccan Chargers': { code: 'DCH', dot: '#94A3B8' },
  'Pune Warriors': { code: 'PWI', dot: '#38BDF8' },
  'Pune Warriors India': { code: 'PWI', dot: '#38BDF8' },
  'Gujarat Lions': { code: 'GL', dot: '#FB923C' },
  'Rising Pune Supergiant': { code: 'RPS', dot: '#E879F9' },
  'Rising Pune Supergiants': { code: 'RPS', dot: '#E879F9' },
  'Kochi Tuskers Kerala': { code: 'KTK', dot: '#F59E0B' },
};

const BOWLER_CREDIT = new Set(['bowled', 'caught', 'lbw', 'stumped', 'caught and bowled', 'hit wicket']);

const code = (team) => FRANCHISE[team]?.code ?? null;
const seasonOf = (date) => Number(String(date).slice(0, 4));

/** Small deterministic PRNG so regenerating the data does not reshuffle the bank. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(20260418);
const pickSome = (arr, n) => {
  const copy = [...arr];
  const out = [];
  while (out.length < n && copy.length) {
    out.push(copy.splice(Math.floor(rng() * copy.length), 1)[0]);
  }
  return out;
};

// ---------------------------------------------------------------------------
// Aggregate the dataset
// ---------------------------------------------------------------------------
const files = fs.readdirSync(dataDir).filter((f) => f.endsWith('.json'));
const players = new Map(); // short name -> aggregate
const stumpedFielders = new Set();
const matches = [];

const blankPlayer = (name) => ({
  name,
  runs: 0,
  wickets: 0,
  matches: 0,
  sixes: 0,
  seasons: new Map(), // season -> Map(code -> appearances)
  titles: 0,
  bestInnings: { runs: 0, matchRef: '' },
  debut: Infinity,
  last: -Infinity,
  teamsSeen: new Set(),
});

for (const file of files) {
  let match;
  try {
    match = JSON.parse(fs.readFileSync(path.join(dataDir, file), 'utf8'));
  } catch {
    continue;
  }
  const info = match.info ?? {};
  const date = info.dates?.[0];
  if (!date) continue;
  const season = seasonOf(date);
  const teams = (info.teams ?? []).map(code).filter(Boolean);
  if (teams.length < 2) continue;

  const squads = new Map(); // code -> Set(names)
  for (const [teamName, list] of Object.entries(info.players ?? {})) {
    const teamCode = code(teamName);
    if (!teamCode) continue;
    squads.set(teamCode, new Set(list));
  }

  const inningsTotals = [];
  for (const [index, inning] of (match.innings ?? []).entries()) {
    if (inning.super_over) continue;
    const battingCode = code(inning.team);
    if (!battingCode) continue;
    let total = 0;
    let wickets = 0;
    const battersThisInnings = new Map();

    for (const over of inning.overs ?? []) {
      for (const delivery of over.deliveries ?? []) {
        const batter = delivery.batter;
        const bowler = delivery.bowler;
        const runs = delivery.runs?.batter ?? 0;
        total += delivery.runs?.total ?? 0;
        wickets += (delivery.wickets ?? []).filter((w) => w.kind !== 'retired hurt').length;

        if (batter) {
          const p = players.get(batter) ?? blankPlayer(batter);
          p.runs += runs;
          if (runs === 6) p.sixes += 1;
          battersThisInnings.set(batter, (battersThisInnings.get(batter) ?? 0) + runs);
          players.set(batter, p);
        }
        if (bowler) {
          const p = players.get(bowler) ?? blankPlayer(bowler);
          const credited = (delivery.wickets ?? []).filter((w) => BOWLER_CREDIT.has(w.kind)).length;
          p.wickets += credited;
          players.set(bowler, p);
        }
        for (const w of delivery.wickets ?? []) {
          if (w.kind === 'stumped') {
            for (const f of w.fielders ?? []) {
              if (f.name) stumpedFielders.add(f.name);
            }
          }
        }
      }
    }

    // Best innings needs the batter's full innings total, not their last hit.
    for (const [batter, runs] of battersThisInnings) {
      const p = players.get(batter);
      if (runs > p.bestInnings.runs) {
        p.bestInnings = { runs, season, team: battingCode, wickets };
      }
    }

    const opponent = teams.find((t) => t !== battingCode) ?? '';
    inningsTotals.push({ team: battingCode, total, wickets, opponent, season, matchId: file });
  }

  const winnerCode = info.outcome?.winner ? code(info.outcome.winner) : null;

  for (const [teamCode, squad] of squads) {
    for (const name of squad) {
      const p = players.get(name) ?? blankPlayer(name);
      p.matches += 1;
      p.debut = Math.min(p.debut, season);
      p.last = Math.max(p.last, season);
      p.teamsSeen.add(teamCode);
      if (!p.seasons.has(season)) p.seasons.set(season, new Map());
      const byTeam = p.seasons.get(season);
      byTeam.set(teamCode, (byTeam.get(teamCode) ?? 0) + 1);
      players.set(name, p);
    }
  }

  matches.push({
    file,
    season,
    date,
    teams,
    squads,
    winnerCode,
    playerOfMatch: info.player_of_match?.[0] ?? null,
    venue: info.venue ?? null,
    matchNumber: info.event?.match_number ?? null,
    outcome: info.outcome ?? null,
    inningsTotals,
  });
}

matches.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

// Finals: last match of each season that produced a winner.
const finals = new Map();
for (const match of matches) {
  if (!match.winnerCode) continue;
  finals.set(match.season, match);
}

// Titles: a player earns one when they turned out for the winning franchise
// in that season (the final XI alone would undercount squad members).
for (const final of finals.values()) {
  for (const p of players.values()) {
    if ((p.seasons.get(final.season)?.get(final.winnerCode) ?? 0) > 0) p.titles += 1;
  }
}

// Season-level batter/bowler totals (needed for Orange/Purple Cap questions).
const secondPass = new Map(players.keys().map((name) => [name, { runs: new Map(), wickets: new Map() }]));
for (const file of files) {
  if (!file.endsWith('.json')) continue;
  let match;
  try {
    match = JSON.parse(fs.readFileSync(path.join(dataDir, file), 'utf8'));
  } catch {
    continue;
  }
  const season = seasonOf(match.info?.dates?.[0]);
  if (!season) continue;
  for (const inning of match.innings ?? []) {
    if (inning.super_over) continue;
    for (const over of inning.overs ?? []) {
      for (const delivery of over.deliveries ?? []) {
        if (delivery.batter) {
          const row = secondPass.get(delivery.batter);
          if (row) row.runs.set(season, (row.runs.get(season) ?? 0) + (delivery.runs?.batter ?? 0));
        }
        if (delivery.bowler) {
          const row = secondPass.get(delivery.bowler);
          if (row) {
            const credited = (delivery.wickets ?? []).filter((w) => BOWLER_CREDIT.has(w.kind)).length;
            row.wickets.set(season, (row.wickets.get(season) ?? 0) + credited);
          }
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Roster output
// ---------------------------------------------------------------------------
const pathFor = (seasonMap) => {
  const ordered = [...seasonMap.keys()].sort((a, b) => a - b);
  const stints = [];
  for (const season of ordered) {
    const byTeam = seasonMap.get(season);
    const primary = [...byTeam.entries()].sort((a, b) => b[1] - a[1])[0][0];
    const lastStint = stints[stints.length - 1];
    if (lastStint && lastStint.team === primary && lastStint.to === season - 1) lastStint.to = season;
    else stints.push({ team: primary, from: season, to: season });
  }
  return stints;
};

const countryFlags = {
  India: '🇮🇳',
  Australia: '🇦🇺',
  England: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
  'South Africa': '🇿🇦',
  'New Zealand': '🇳🇿',
  'West Indies': '🌴',
  'Sri Lanka': '🇱🇰',
  Afghanistan: '🇦🇫',
  Bangladesh: '🇧🇩',
  Pakistan: '🇵🇰',
  Ireland: '🇮🇪',
  Zimbabwe: '🇿🇼',
  Netherlands: '🇳🇱',
  Nepal: '🇳🇵',
};

const ROSTER_MAP = new Map(ROSTER.map((r) => [r.key, r]));

// Optional Cricsheet people.csv enrichment for full unique names
const peopleNames = new Map();
const peopleCsvPath = path.join(ROOT, '.data/people.csv');
if (fs.existsSync(peopleCsvPath)) {
  const lines = fs.readFileSync(peopleCsvPath, 'utf8').split(/\r?\n/);
  for (let i = 1; i < lines.length; i += 1) {
    const parts = lines[i].split(',');
    if (parts.length >= 3 && parts[1] && parts[2]) {
      peopleNames.set(parts[1].trim(), parts[2].trim());
    }
  }
}

function inferRole(raw) {
  if (stumpedFielders.has(raw.name)) return 'WK-Batter';
  if (raw.runs >= 100 && raw.wickets >= 8) return 'All-Rounder';
  if (raw.wickets > raw.runs / 18 && raw.wickets >= 1) return 'Bowler';
  return 'Batter';
}

const roster = [];
const missing = [];
for (const entry of ROSTER) {
  if (!players.has(entry.key)) missing.push(entry.key);
}

for (const raw of players.values()) {
  if (raw.matches < 1 || raw.seasons.size < 1) continue;
  const curated = ROSTER_MAP.get(raw.name);
  const stints = pathFor(raw.seasons);
  const pathLabels = stints.map((s) => (s.from === s.to ? `${s.from}: ${s.team}` : `${s.from}–${s.to}: ${s.team}`));
  const country = curated?.country ?? 'IPL';

  roster.push({
    key: raw.name,
    name: curated?.name ?? peopleNames.get(raw.name) ?? raw.name,
    country,
    flag: countryFlags[country] ?? '🏏',
    role: curated?.role ?? inferRole(raw),
    captain: Boolean(curated?.captain),
    currentTeam: stints[stints.length - 1]?.team ?? [...raw.teamsSeen][0],
    debut: raw.debut,
    lastSeason: raw.last,
    titles: raw.titles,
    runs: raw.runs,
    wickets: raw.wickets,
    matches: raw.matches,
    sixes: raw.sixes,
    bestScore: raw.bestInnings.runs,
    teams: [...new Set(stints.map((s) => s.team))],
    path: pathLabels,
  });
}

roster.sort((a, b) => b.matches - a.matches || b.runs - a.runs);
roster.forEach((p, index) => {
  p.id = index + 1;
});

if (missing.length) {
  console.error(`Roster names not found in dataset (${missing.length}): ${missing.join(', ')}`);
}

const limit = report ? Number(args[args.indexOf('--report') + 1] || 120) : 0;
if (report) {
  const top = [...players.values()].sort((a, b) => b.matches - a.matches).slice(0, limit);
  console.table(
    top.map((p) => ({
      key: p.name,
      matches: p.matches,
      runs: p.runs,
      wickets: p.wickets,
      titles: p.titles,
      debut: p.debut,
      teams: [...p.teamsSeen].join('/'),
    })),
  );
}

// ---------------------------------------------------------------------------
// Seasons + records
// ---------------------------------------------------------------------------
const teamSeasons = new Map(); // franchise -> Set of seasons it played
for (const match of matches) {
  for (const teamCode of match.teams) {
    if (!teamSeasons.has(teamCode)) teamSeasons.set(teamCode, new Set());
    teamSeasons.get(teamCode).add(match.season);
  }
}

const activeTeams = (season) =>
  [...teamSeasons.entries()].filter(([, seasons]) => seasons.has(season)).map(([teamCode]) => teamCode);

const seasonRows = [];
for (const [season, final] of [...finals.entries()].sort((a, b) => a[0] - b[0])) {
  const seasonRuns = [];
  const seasonWickets = [];
  for (const [name, row] of secondPass) {
    const runs = row.runs.get(season) ?? 0;
    const wickets = row.wickets.get(season) ?? 0;
    if (runs > 0) seasonRuns.push({ name, value: runs });
    if (wickets > 0) seasonWickets.push({ name, value: wickets });
  }
  seasonRuns.sort((a, b) => b.value - a.value);
  seasonWickets.sort((a, b) => b.value - a.value);
  const loserCode = final.teams.find((t) => t !== final.winnerCode) ?? null;
  seasonRows.push({
    season,
    champion: final.winnerCode,
    runnerUp: loserCode,
    finalDate: final.date,
    finalVenue: final.venue,
    playerOfMatch: final.playerOfMatch,
    margin: final.outcome?.by ?? null,
    orangeCap: seasonRuns[0]?.name && seasonRuns[0].value > (seasonRuns[1]?.value ?? 0) ? seasonRuns[0] : null,
    purpleCap: seasonWickets[0]?.name && seasonWickets[0].value > (seasonWickets[1]?.value ?? 0) ? seasonWickets[0] : null,
  });
}

const titlesByTeam = {};
const finalsByTeam = {};
for (const row of seasonRows) {
  titlesByTeam[row.champion] = (titlesByTeam[row.champion] ?? 0) + 1;
  for (const team of [row.champion, row.runnerUp].filter(Boolean)) {
    finalsByTeam[team] = (finalsByTeam[team] ?? 0) + 1;
  }
}

let highestTeamTotal = { total: 0 };
for (const match of matches) {
  for (const innings of match.inningsTotals) {
    if (innings.total > highestTeamTotal.total) {
      highestTeamTotal = {
        total: innings.total,
        wickets: innings.wickets,
        team: innings.team,
        season: match.season,
        opponent: match.teams.find((t) => t !== innings.team),
      };
    }
  }
}

let highestIndividual = { runs: 0 };
for (const p of players.values()) {
  if (p.bestInnings?.runs > highestIndividual.runs) {
    highestIndividual = { runs: p.bestInnings.runs, name: p.name, season: p.bestInnings.season, team: p.bestInnings.team };
  }
}

const venueCounts = new Map();
for (const match of matches) {
  if (!match.venue) continue;
  venueCounts.set(match.venue, (venueCounts.get(match.venue) ?? 0) + 1);
}
const topVenue = [...venueCounts.entries()].sort((a, b) => b[1] - a[1])[0];

const seasonFirstCentury = (() => {
  const centuries = [];
  for (const file of files) {
    if (!file.endsWith('.json')) continue;
    let match;
    try {
      match = JSON.parse(fs.readFileSync(path.join(dataDir, file), 'utf8'));
    } catch {
      continue;
    }
    const season = seasonOf(match.info?.dates?.[0]);
    for (const inning of match.innings ?? []) {
      if (inning.super_over) continue;
      const perBatter = new Map();
      for (const over of inning.overs ?? []) {
        for (const delivery of over.deliveries ?? []) {
          if (delivery.batter) perBatter.set(delivery.batter, (perBatter.get(delivery.batter) ?? 0) + (delivery.runs?.batter ?? 0));
        }
      }
      for (const [name, runs] of perBatter) {
        if (runs >= 100) centuries.push({ name, runs, season, date: match.info?.dates?.[0] });
      }
    }
  }
  return centuries.sort((a, b) => (a.date < b.date ? -1 : 1))[0] ?? null;
})();

const records = {
  highestTeamTotal,
  highestIndividual,
  topVenue: topVenue ? { venue: topVenue[0], matches: topVenue[1] } : null,
  seasonFirstCentury,
  titlesByTeam,
  finalsByTeam,
  matchesPlayed: matches.length,
  seasons: seasonRows.map((s) => s.season),
};

// ---------------------------------------------------------------------------
// Trivia bank — every question is generated from the dataset, so it is factual.
// ---------------------------------------------------------------------------
const teamCodes = [...new Set(matches.flatMap((m) => m.teams))];
const displayName = (key) => roster.find((p) => p.key === key)?.name ?? key;
const teamName = (teamCode) => {
  const entry = Object.entries(FRANCHISE).find(([, value]) => value.code === teamCode);
  return entry ? entry[0] : teamCode;
};
const fullTeam = {
  CSK: 'Chennai Super Kings',
  MI: 'Mumbai Indians',
  RCB: 'Royal Challengers Bengaluru',
  KKR: 'Kolkata Knight Riders',
  SRH: 'Sunrisers Hyderabad',
  DC: 'Delhi Capitals',
  RR: 'Rajasthan Royals',
  PBKS: 'Punjab Kings',
  GT: 'Gujarat Titans',
  LSG: 'Lucknow Super Giants',
  DCH: 'Deccan Chargers',
  PWI: 'Pune Warriors India',
  GL: 'Gujarat Lions',
  RPS: 'Rising Pune Supergiant',
  KTK: 'Kochi Tuskers Kerala',
};

const trivia = [];
const addQuestion = (category, q, answer, distractors, exp) => {
  const options = [answer, ...distractors.filter((d) => d && d !== answer)].slice(0, 4);
  if (options.length < 4) return;
  trivia.push({ id: `q${trivia.length + 1}`, category, q, options, answer, exp });
};

// Only generate a question when the answer is on the curated roster, and draw
// distractors from the roster too so every option is a recognisable name.
const rosterKeys = new Set(ROSTER.map((entry) => entry.key));
const rosterDistractors = (exclude, count = 3) =>
  pickSome(
    ROSTER.filter((entry) => entry.key !== exclude).map((entry) => entry.name),
    count,
  );

for (const row of seasonRows) {
  const champ = fullTeam[row.champion];
  const others = pickSome(activeTeams(row.season).filter((t) => t !== row.champion), 3).map((t) => fullTeam[t]);
  addQuestion(
    'Champions',
    `Which franchise won the IPL in ${row.season}?`,
    champ,
    others,
    `${champ} beat ${fullTeam[row.runnerUp] ?? 'the runners-up'} in the ${row.season} final${row.finalVenue ? ` at ${row.finalVenue}` : ''}.`,
  );

  if (row.orangeCap && rosterKeys.has(row.orangeCap.name)) {
    const cap = displayName(row.orangeCap.name);
    addQuestion(
      'Orange Cap',
      `Who won the Orange Cap as the top run-scorer of IPL ${row.season}?`,
      cap,
      rosterDistractors(row.orangeCap.name),
      `${cap} scored ${row.orangeCap.value} runs in IPL ${row.season}.`,
    );
  }

  if (row.purpleCap && rosterKeys.has(row.purpleCap.name)) {
    const cap = displayName(row.purpleCap.name);
    addQuestion(
      'Purple Cap',
      `Who was the leading wicket-taker of IPL ${row.season}?`,
      cap,
      rosterDistractors(row.purpleCap.name),
      `${cap} took ${row.purpleCap.value} wickets in IPL ${row.season}.`,
    );
  }

  if (row.playerOfMatch && rosterKeys.has(row.playerOfMatch)) {
    const mvp = displayName(row.playerOfMatch);
    addQuestion(
      'Finals',
      `Who was Player of the Match in the ${row.season} IPL final?`,
      mvp,
      rosterDistractors(row.playerOfMatch),
      `${mvp} took the award in the ${row.season} final${row.finalVenue ? ` at ${row.finalVenue}` : ''}.`,
    );
  }
}

const titlesSorted = Object.entries(titlesByTeam).sort((a, b) => b[1] - a[1]);
const topTitles = titlesSorted[0];
if (topTitles) {
  const wrong = pickSome(titlesSorted.slice(1).map(([team]) => fullTeam[team]), 3);
  addQuestion(
    'Records',
    `Which franchise has won the most IPL titles in this dataset?`,
    fullTeam[topTitles[0]],
    wrong,
    `${fullTeam[topTitles[0]]} lead with ${topTitles[1]} IPL titles.`,
  );
}

const finalistsSorted = Object.entries(finalsByTeam).sort((a, b) => b[1] - a[1]);
if (finalistsSorted[0]) {
  const wrong = pickSome(finalistsSorted.slice(1).map(([team]) => fullTeam[team]), 3);
  addQuestion(
    'Records',
    'Which franchise has appeared in the most IPL finals?',
    fullTeam[finalistsSorted[0][0]],
    wrong,
    `${fullTeam[finalistsSorted[0][0]]} have reached ${finalistsSorted[0][1]} finals.`,
  );
}

const topRunScorer = [...players.values()].sort((a, b) => b.runs - a.runs)[0];
const topWicketTaker = [...players.values()].sort((a, b) => b.wickets - a.wickets)[0];
const topAppearances = [...players.values()].sort((a, b) => b.matches - a.matches)[0];

for (const [question, leader, stat] of [
  ['Which batter has scored the most runs in IPL history?', topRunScorer, `${topRunScorer.runs.toLocaleString('en-IN')} IPL runs`],
  ['Which bowler has taken the most wickets in IPL history?', topWicketTaker, `${topWicketTaker.wickets} IPL wickets`],
  ['Which player has played the most IPL matches?', topAppearances, `${topAppearances.matches} IPL appearances`],
]) {
  addQuestion('All-time', question, displayName(leader.name), rosterDistractors(leader.name), `${displayName(leader.name)} has ${stat}.`);
}

if (highestTeamTotal.total) {
  const distractors = pickSome(activeTeams(highestTeamTotal.season).filter((t) => t !== highestTeamTotal.team), 3).map((t) => fullTeam[t]);
  addQuestion(
    'Records',
    `Which franchise holds the highest team total in IPL history (${highestTeamTotal.total}/${highestTeamTotal.wickets})?`,
    fullTeam[highestTeamTotal.team],
    distractors,
    `${fullTeam[highestTeamTotal.team]} scored ${highestTeamTotal.total} against ${fullTeam[highestTeamTotal.opponent]} in ${highestTeamTotal.season}.`,
  );
}

if (highestIndividual.runs) {
  const others = rosterDistractors(highestIndividual.name);
  addQuestion(
    'Records',
    'Which batter holds the highest individual score in IPL history?',
    displayName(highestIndividual.name),
    others,
    `${displayName(highestIndividual.name)} made ${highestIndividual.runs} for ${fullTeam[highestIndividual.team]} in ${highestIndividual.season}.`,
  );
}

if (records.topVenue) {
  const otherVenues = [...venueCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(1, 4)
    .map(([venue]) => venue);
  addQuestion(
    'Venues',
    'Which venue has hosted the most IPL matches?',
    records.topVenue.venue,
    otherVenues,
    `${records.topVenue.venue} has hosted ${records.topVenue.matches} IPL matches.`,
  );
}

if (seasonFirstCentury) {
  const others = pickSome(
    [...players.values()].map((p) => p.name).filter((n) => n !== seasonFirstCentury.name),
    3,
  ).map(displayName);
  addQuestion(
    'History',
    'Who scored the first century in IPL history?',
    displayName(seasonFirstCentury.name),
    others,
    `${displayName(seasonFirstCentury.name)} made ${seasonFirstCentury.runs} in the ${seasonFirstCentury.season} season.`,
  );
}

// ---------------------------------------------------------------------------
// Write artifacts
// ---------------------------------------------------------------------------
fs.mkdirSync(path.join(ROOT, 'server/data'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'server/data/players.json'), JSON.stringify(roster, null, 1));
fs.writeFileSync(path.join(ROOT, 'server/data/seasons.json'), JSON.stringify({ seasons: seasonRows, records }, null, 1));
fs.writeFileSync(path.join(ROOT, 'server/data/trivia.json'), JSON.stringify(trivia, null, 1));

console.log(`matches parsed:      ${matches.length} (${matches[0]?.season}–${matches[matches.length - 1]?.season})`);
console.log(`players found:        ${players.size}`);
console.log(`roster written:       ${roster.length}`);
console.log(`seasons written:      ${seasonRows.length}`);
console.log(`trivia questions:     ${trivia.length}`);
console.log(`top run-scorer:       ${topRunScorer.name} (${topRunScorer.runs})`);
console.log(`top wicket-taker:     ${topWicketTaker.name} (${topWicketTaker.wickets})`);
console.log(`highest team total:   ${highestTeamTotal.team} ${highestTeamTotal.total}`);
console.log(`highest IPL innings:  ${highestIndividual.name} ${highestIndividual.runs}`);
