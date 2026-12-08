import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';

fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });

export const db = new DatabaseSync(config.dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    handle          TEXT    NOT NULL,
    handle_key      TEXT    NOT NULL UNIQUE,
    email           TEXT    UNIQUE,
    password_hash   TEXT,
    is_guest        INTEGER NOT NULL DEFAULT 1,
    xp              INTEGER NOT NULL DEFAULT 0,
    coins           INTEGER NOT NULL DEFAULT 0,
    dp              INTEGER NOT NULL DEFAULT 0,
    streak          INTEGER NOT NULL DEFAULT 0,
    best_streak     INTEGER NOT NULL DEFAULT 0,
    last_streak_day TEXT,
    created_at      INTEGER NOT NULL,
    updated_at      INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT    PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
  CREATE INDEX IF NOT EXISTS sessions_expires ON sessions(expires_at);

  CREATE TABLE IF NOT EXISTS daily_runs (
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day        TEXT    NOT NULL,
    mode       TEXT    NOT NULL,
    state      TEXT    NOT NULL,
    score      INTEGER NOT NULL DEFAULT 0,
    moves      INTEGER NOT NULL DEFAULT 0,
    solved     INTEGER NOT NULL DEFAULT 0,
    finished   INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, day, mode)
  );
  CREATE INDEX IF NOT EXISTS daily_runs_day ON daily_runs(day);

  CREATE TABLE IF NOT EXISTS sweeps (
    user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day       TEXT    NOT NULL,
    claimed_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, day)
  );

  CREATE TABLE IF NOT EXISTS challenge_progress (
    user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day          TEXT    NOT NULL,
    challenge_id TEXT    NOT NULL,
    progress     INTEGER NOT NULL DEFAULT 0,
    claimed      INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, day, challenge_id)
  );

  CREATE TABLE IF NOT EXISTS ledger (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day        TEXT    NOT NULL,
    source     TEXT    NOT NULL,
    dp         INTEGER NOT NULL DEFAULT 0,
    coins      INTEGER NOT NULL DEFAULT 0,
    xp         INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS ledger_user_day ON ledger(user_id, day);
  CREATE INDEX IF NOT EXISTS ledger_day ON ledger(day);

  CREATE TABLE IF NOT EXISTS title_runs (
    user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    state      TEXT    NOT NULL,
    day        TEXT,
    awarded    INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS auction_runs (
    user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    state      TEXT    NOT NULL,
    day        TEXT,
    awarded    INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS blitz_runs (
    user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    state      TEXT    NOT NULL,
    best_streak INTEGER NOT NULL DEFAULT 0,
    day        TEXT,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS grid_picks (
    board_index INTEGER NOT NULL,
    cell_index  INTEGER NOT NULL,
    player_id   INTEGER NOT NULL,
    picks       INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (board_index, cell_index, player_id)
  );
`);

/** Run a function inside an immediate write transaction. */
export function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      /* the transaction was already rolled back */
    }
    throw error;
  }
}

const statements = new Map();
/** Prepare-once helper. Statements are safe to reuse across requests. */
export function sql(query) {
  let statement = statements.get(query);
  if (!statement) {
    statement = db.prepare(query);
    statements.set(query, statement);
  }
  return statement;
}

export function pruneSessions(now = Date.now()) {
  sql('DELETE FROM sessions WHERE expires_at < ?').run(now);
}
