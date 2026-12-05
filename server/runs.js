import { sql } from './db.js';

export function loadRun(userId, day, mode) {
  const row = sql('SELECT state FROM daily_runs WHERE user_id = ? AND day = ? AND mode = ?').get(userId, day, mode);
  return row ? JSON.parse(row.state) : null;
}

export function saveRun(userId, day, mode, run, now = Date.now()) {
  const finished = run.status && run.status !== 'playing' ? 1 : 0;
  const solved = run.status === 'won' ? 1 : 0;
  const score = run.score ?? 0;
  const moves = run.guesses?.length ?? run.answers?.length ?? run.misses?.length ?? 0;

  sql(
    `INSERT INTO daily_runs (user_id, day, mode, state, score, moves, solved, finished, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (user_id, day, mode) DO UPDATE SET
       state = excluded.state,
       score = MAX(daily_runs.score, excluded.score),
       moves = excluded.moves,
       solved = MAX(daily_runs.solved, excluded.solved),
       finished = MAX(daily_runs.finished, excluded.finished),
       updated_at = excluded.updated_at`,
  ).run(userId, day, mode, JSON.stringify(run), score, moves, solved, finished, now);

  return { finished, solved, score };
}
