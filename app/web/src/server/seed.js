import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { config } from './config.js';
import { MetaRecord, Player, PlayerSeason, Season, TriviaQuestion } from './models/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const candidateDirs = [
  path.resolve(here, '../../../../server/data'),
  path.resolve(process.cwd(), '../../server/data'),
  path.resolve(process.cwd(), 'server/data'),
];
const dataDir = candidateDirs.find((d) => fs.existsSync(d)) ?? candidateDirs[0];

function parsePlayerStints(player) {
  const out = [];
  for (const entry of player.path || []) {
    const [yearsPart, teamPart] = entry.split(':').map((s) => s.trim());
    if (!yearsPart || !teamPart) continue;
    const nums = yearsPart.split(/[–-]/).map((n) => Number(n.trim()));
    const start = nums[0];
    const end = nums[1] ?? nums[0];
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
    for (let y = start; y <= end; y += 1) out.push({ team: teamPart, season: y });
  }
  if (!out.length) out.push({ team: player.currentTeam, season: player.debut });
  return out;
}

function basePlayerRating(player) {
  const runScore = Math.min(10, (player.runs || 0) / 650);
  const wktScore = Math.min(10, (player.wickets || 0) / 18);
  const expScore = Math.min(4, (player.matches || 0) / 60);
  const titleScore = Math.min(3, (player.titles || 0) * 0.6);
  const capScore = player.captain ? 1 : 0;
  return Math.min(96, Math.max(76, Math.round(73 + runScore + wktScore + expScore + titleScore + capScore)));
}

export async function seedPlayerSeasons({ force = false } = {}) {
  const existing = await PlayerSeason.countDocuments();
  if (existing > 0 && !force) return { skipped: true, playerSeasons: existing };

  const [players, seasons] = await Promise.all([Player.find({}).lean(), Season.find({}).lean()]);
  const seasonByYear = new Map(seasons.map((s) => [Number(s.season), s]));

  const docs = [];
  const seen = new Set();
  for (const p of players) {
    const base = basePlayerRating(p);
    for (const stint of parsePlayerStints(p)) {
      const uniq = `${p.id}:${stint.team}:${stint.season}`;
      if (seen.has(uniq)) continue;
      seen.add(uniq);

      const s = seasonByYear.get(stint.season);
      const isChampion = Boolean(s && s.champion === stint.team);
      const isOrangeCap = Boolean(s?.orangeCap?.name && (s.orangeCap.name === p.key || s.orangeCap.name === p.name));
      const isPurpleCap = Boolean(s?.purpleCap?.name && (s.purpleCap.name === p.key || s.purpleCap.name === p.name));
      const isPotmFinal = Boolean(s?.playerOfMatch && (s.playerOfMatch === p.key || s.playerOfMatch === p.name));

      const boost = (isChampion ? 2 : 0) + (isOrangeCap || isPurpleCap ? 4 : 0) + (isPotmFinal ? 2 : 0);
      const rating = Math.min(99, base + boost);

      docs.push({
        playerId: p.id,
        name: p.name,
        team: stint.team,
        season: stint.season,
        rating,
        isChampion,
        isOrangeCap,
        isPurpleCap,
        isPotmFinal,
      });
    }
  }

  await PlayerSeason.bulkWrite(
    docs.map((d) => ({
      updateOne: {
        filter: { playerId: d.playerId, team: d.team, season: d.season },
        update: { $set: d },
        upsert: true,
      },
    })),
  );

  return { skipped: false, playerSeasons: docs.length };
}

export async function seedDatabase({ force = false } = {}) {
  const existingCount = await Player.countDocuments();
  if (existingCount > 0 && !force) {
    const ps = await seedPlayerSeasons({ force: false });
    return { skipped: true, players: existingCount, playerSeasons: ps.playerSeasons };
  }

  const players = JSON.parse(fs.readFileSync(path.join(dataDir, 'players.json'), 'utf8'));
  const seasonsFile = JSON.parse(fs.readFileSync(path.join(dataDir, 'seasons.json'), 'utf8'));
  const trivia = JSON.parse(fs.readFileSync(path.join(dataDir, 'trivia.json'), 'utf8'));

  await Player.bulkWrite(
    players.map((p) => ({ updateOne: { filter: { id: p.id }, update: { $set: p }, upsert: true } })),
  );
  await Season.bulkWrite(
    seasonsFile.seasons.map((s) => ({ updateOne: { filter: { season: s.season }, update: { $set: s }, upsert: true } })),
  );
  await TriviaQuestion.bulkWrite(
    trivia.map((q) => ({ updateOne: { filter: { id: q.id }, update: { $set: q }, upsert: true } })),
  );
  await MetaRecord.updateOne(
    { key: 'ipl_records' },
    { $set: { key: 'ipl_records', value: seasonsFile.records } },
    { upsert: true },
  );

  const ps = await seedPlayerSeasons({ force: true });

  return {
    skipped: false,
    players: players.length,
    seasons: seasonsFile.seasons.length,
    trivia: trivia.length,
    playerSeasons: ps.playerSeasons,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await mongoose.connect(config.mongoUri);
  const result = await seedDatabase({ force: true });
  console.log('MongoDB seed complete:', result);
  await mongoose.disconnect();
}
