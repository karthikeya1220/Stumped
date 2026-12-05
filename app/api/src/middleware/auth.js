import crypto from 'node:crypto';
import { config } from '../config.js';
import { Session, User } from '../models/index.js';

export const SESSION_COOKIE = 'stumped_session';
const DAY_MS = 86400000;
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEYLEN = 64;

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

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

export async function startSession(res, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + config.sessionDays * DAY_MS);
  await Session.create({ tokenHash: hashToken(token), userId, expiresAt });
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.secureCookies,
    maxAge: config.sessionDays * DAY_MS,
    path: '/',
  });
  return token;
}

export async function endSession(req, res) {
  const token = req.cookies?.[SESSION_COOKIE] || req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (token) await Session.deleteOne({ tokenHash: hashToken(token) });
  res.clearCookie(SESSION_COOKIE, { path: '/' });
}

export async function createGuest() {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const handle = `Guest_${crypto.randomBytes(3).toString('hex')}`;
    try {
      return await User.create({ handle, handleKey: handle.toLowerCase(), isGuest: true });
    } catch (err) {
      if (err?.code !== 11000) throw err;
    }
  }
  throw new Error('Could not allocate guest handle');
}

export async function sessionMiddleware(req, res, next) {
  try {
    const rawToken =
      req.cookies?.[SESSION_COOKIE] ||
      (req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7).trim() : null);

    let user = null;
    if (rawToken) {
      const sess = await Session.findOne({ tokenHash: hashToken(rawToken) });
      if (sess && sess.expiresAt > new Date()) {
        user = await User.findById(sess.userId);
      } else if (sess) {
        await Session.deleteOne({ _id: sess._id });
      }
    }

    if (!user) {
      user = await createGuest();
      await startSession(res, user._id);
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}
