import { DailyRun } from '../models/index.js';

export async function loadRun(userId, day, mode) {
  const doc = await DailyRun.findOne({ userId, day, mode }).lean();
  return doc ? doc.state : null;
}

export async function saveRun(userId, day, mode, run) {
  const finished = Boolean(run.status && run.status !== 'playing');
  const solved = run.status === 'won';
  const score = run.score ?? 0;
  const moves = run.guesses?.length ?? run.answers?.length ?? run.misses?.length ?? 0;

  const existing = await DailyRun.findOne({ userId, day, mode });
  if (!existing) {
    await DailyRun.create({ userId, day, mode, state: run, score, moves, solved, finished });
  } else {
    existing.state = run;
    existing.score = Math.max(existing.score ?? 0, score);
    existing.moves = moves;
    existing.solved = Boolean(existing.solved || solved);
    existing.finished = Boolean(existing.finished || finished);
    existing.markModified('state');
    await existing.save();
  }
  return { finished, solved, score };
}
