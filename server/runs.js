import { DailyRun } from './models/index.js';

export async function loadRun(userId, day, mode) {
  const row = await DailyRun.findOne({ userId, day, mode }, { state: 1 }).lean();
  return row ? row.state : null;
}

export async function saveRun(userId, day, mode, run) {
  const finished = Boolean(run.status && run.status !== 'playing');
  const solved = run.status === 'won';
  const score = run.score ?? 0;
  const moves = run.guesses?.length ?? run.answers?.length ?? run.misses?.length ?? 0;

  const existing = await DailyRun.findOne({ userId, day, mode }).lean();
  const nextScore = Math.max(existing?.score ?? 0, score);
  const nextSolved = Boolean(existing?.solved || solved);
  const nextFinished = Boolean(existing?.finished || finished);

  await DailyRun.updateOne(
    { userId, day, mode },
    {
      $set: {
        state: run,
        score: nextScore,
        moves,
        solved: nextSolved,
        finished: nextFinished,
      },
    },
    { upsert: true },
  );

  return { finished: nextFinished, solved: nextSolved, score: nextScore };
}
