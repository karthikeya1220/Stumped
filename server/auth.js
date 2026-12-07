/**
 * Accounts and sessions.
 *
 * Passwords use scrypt with a per-user salt. Session tokens are random, stored
 * only as SHA-256 hashes, and travel in an HttpOnly, SameSite=Lax cookie.
 * Every visitor gets a guest account so progress is never lost to a refresh;
 * registering upgrades that guest row, keeping everything they earned.
 */
import crypto from 'node:crypto';
import { config } from './config.js';
import { sql, tx } from './db.js';

export const SESSION_COOKIE = 'dg_session';
const DAY_MS = 86400000;
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEYLEN = 64;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(password.normalize('NFKC'), salt, KEYLEN, SCRYPT_OPTIONS);
  return `scrypt$${salt.toString('base64url')}$${derived.toString('base64url')}`;
}

export function verifyPassword(password, stored) {
  if (typeof stored !== 'string') return false;
  const [scheme, saltPart, hashPart] = stored.split('$');
  if (scheme !== 'scrypt' || !saltPart || !hashPart) return false;
  try {
    const salt = Buffer.from(saltPart, 'base64url');
    const expected = Buffer.from(hashPart, 'base64url');
    const derived = crypto.scryptSync(password.normalize('NFKC'), salt, expected.length, SCRYPT_OPTIONS);
    return expected.length === derived.length && crypto.timingSafeEqual(expected, derived);
  } catch {
    return false;
  }
}

const tokenHash = (token) => crypto.createHash('sha256').update(token).digest('hex');

export function parseCookies(header = '') {
  const cookies = {};
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const name = part.slice(0, index).trim();
    if (!name) continue;
    cookies[name] = decodeURIComponent(part.slice(index + 1).trim());
  }
  return cookies;
}

function cookieHeader(token, expires) {
  const parts = [
    `${SESSION_COOKIE}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.floor((expires - Date.now()) / 1000)}`,
  ];
  if (config.secureCookies) parts.push('Secure');
  return parts.join('; ');
}

function clearCookieHeader() {
  const parts = [`${SESSION_COOKIE}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (config.secureCookies) parts.push('Secure');
  return parts.join('; ');
}

function sessionTokenFromRequest(req) {
  const auth = req.headers.authorization;
  if (typeof auth === 'string' && auth.toLowerCase().startsWith('bearer ')) {
    const bearer = auth.slice(7).trim();
    if (bearer) return bearer;
  }
  return parseCookies(req.headers.cookie)[SESSION_COOKIE];
}

export function userFromRequest(req) {
  const token = sessionTokenFromRequest(req);
  if (!token) return null;
  const hash = tokenHash(token);
  const row = sql(
    `SELECT u.*, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?`,
  ).get(hash);
  if (!row) return null;
  if (row.expires_at < Date.now()) {
    sql('DELETE FROM sessions WHERE token_hash = ?').run(hash);
    return null;
  }
  return row;
}

export function startSession(res, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  const expires = now + config.sessionDays * DAY_MS;
  sql('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(
    tokenHash(token),
    userId,
    now,
    expires,
  );
  res.setHeader('Set-Cookie', cookieHeader(token, expires));
  res.setHeader('X-Session-Token', token);
  return token;
}

export function endSession(req, res) {
  const token = sessionTokenFromRequest(req);
  if (token) sql('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash(token));
  res.setHeader('Set-Cookie', clearCookieHeader());
}

export function createGuest() {
  const now = Date.now();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const handle = `Guest_${crypto.randomBytes(3).toString('hex')}`;
    try {
      const result = sql(
        `INSERT INTO users (handle, handle_key, is_guest, created_at, updated_at)
         VALUES (?, ?, 1, ?, ?)`,
      ).run(handle, handle.toLowerCase(), now, now);
      return sql('SELECT * FROM users WHERE id = ?').get(result.lastInsertRowid);
    } catch (error) {
      if (!String(error.message).includes('UNIQUE')) throw error;
    }
  }
  throw new Error('Could not allocate a guest handle');
}

/** Copy a guest's progress onto the account they just signed in to. */
function adoptGuestProgress(guestId, accountId) {
  tx(() => {
    sql(
      `INSERT OR IGNORE INTO daily_runs (user_id, day, mode, state, score, moves, solved, finished, updated_at)
       SELECT ?, day, mode, state, score, moves, solved, finished, updated_at FROM daily_runs WHERE user_id = ?`,
    ).run(accountId, guestId);

    sql(
      `INSERT OR IGNORE INTO sweeps (user_id, day, claimed_at)
       SELECT ?, day, claimed_at FROM sweeps WHERE user_id = ?`,
    ).run(accountId, guestId);

    sql(
      `INSERT OR IGNORE INTO challenge_progress (user_id, day, challenge_id, progress, claimed)
       SELECT ?, day, challenge_id, progress, claimed FROM challenge_progress WHERE user_id = ?`,
    ).run(accountId, guestId);

    sql('DELETE FROM title_runs WHERE user_id = ?').run(accountId);
    sql(
      `INSERT OR IGNORE INTO title_runs (user_id, state, day, awarded, updated_at)
       SELECT ?, state, day, awarded, updated_at FROM title_runs WHERE user_id = ?`,
    ).run(accountId, guestId);
  });
}

export function createAccount({ handle, email, password, guestId }) {
  const now = Date.now();
  const passwordHash = hashPassword(password);
  return tx(() => {
    if (guestId) {
      sql(
        `UPDATE users
            SET handle = ?, handle_key = ?, email = ?, password_hash = ?, is_guest = 0, updated_at = ?
          WHERE id = ? AND is_guest = 1`,
      ).run(handle, handle.toLowerCase(), email, passwordHash, now, guestId);
      return sql('SELECT * FROM users WHERE id = ?').get(guestId);
    }
    const result = sql(
      `INSERT INTO users (handle, handle_key, email, password_hash, is_guest, created_at, updated_at)
       VALUES (?, ?, ?, ?, 0, ?, ?)`,
    ).run(handle, handle.toLowerCase(), email, passwordHash, now, now);
    return sql('SELECT * FROM users WHERE id = ?').get(result.lastInsertRowid);
  });
}

export function login({ email, password, currentUser }) {
  const account = sql('SELECT * FROM users WHERE email = ?').get(email);
  if (!account || !verifyPassword(password, account.password_hash)) return null;

  if (currentUser && currentUser.is_guest && currentUser.id !== account.id) {
    adoptGuestProgress(currentUser.id, account.id);
  }
  return account;
}
