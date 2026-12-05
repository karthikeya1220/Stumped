import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { config } from './config.js';
import { MetaRecord, Player, Season, TriviaQuestion } from './models/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(here, '../../../server/data');

export async function seedDatabase({ force = false } = {}) {
  const existingCount = await Player.countDocuments();
  if (existingCount > 0 && !force) {
    return { skipped: true, players: existingCount };
  }

  const players = JSON.parse(fs.readFileSync(path.join(dataDir, 'players.json'), 'utf8'));
  const seasonsFile = JSON.parse(fs.readFileSync(path.join(dataDir, 'seasons.json'), 'utf8'));
  const trivia = JSON.parse(fs.readFileSync(path.join(dataDir, 'trivia.json'), 'utf8'));

  await Player.bulkWrite(
    players.map((p) => ({
      updateOne: {
        filter: { id: p.id },
        update: { $set: p },
        upsert: true,
      },
    })),
  );

  await Season.bulkWrite(
    seasonsFile.seasons.map((s) => ({
      updateOne: {
        filter: { season: s.season },
        update: { $set: s },
        upsert: true,
      },
    })),
  );

  await TriviaQuestion.bulkWrite(
    trivia.map((q) => ({
      updateOne: {
        filter: { id: q.id },
        update: { $set: q },
        upsert: true,
      },
    })),
  );

  await MetaRecord.updateOne(
    { key: 'ipl_records' },
    { $set: { key: 'ipl_records', value: seasonsFile.records } },
    { upsert: true },
  );

  return {
    skipped: false,
    players: players.length,
    seasons: seasonsFile.seasons.length,
    trivia: trivia.length,
  };
}

// Allow running directly via `npm run seed` (with --force to overwrite)
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const force = process.argv.includes('--force');
  await mongoose.connect(config.mongoUri);
  const result = await seedDatabase({ force: force || true });
  console.log('MongoDB seed complete:', result);
  await mongoose.disconnect();
}
