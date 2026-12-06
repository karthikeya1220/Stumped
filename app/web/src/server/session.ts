import crypto from 'node:crypto';
import type { NextRequest, NextResponse } from 'next/server';
import { config } from './config.js';
import { Session, User } from './models/index.js';

export const SESSION_COOKIE = 'stumped_session';
const DAY_MS = 86400000;
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEYLEN = 64;

const hashToken = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

export function hashPassword(password: string) {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(password.normalize('NFKC'), salt, KEYLEN, SCRYPT_OPTIONS);
  return `scrypt$${salt.toString('base64url')}$${derived.toString('base64url')}`;
}

export function verifyPassword(password: string, stored: string) {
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

export type CookieOp =
  | { kind: 'set'; name: string; value: string; maxAgeSec: number }
  | { kind: 'clear'; name: string };

export async function startSession(cookiesOut: CookieOp[], userId: unknown) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + config.sessionDays * DAY_MS);
  await Session.create({ tokenHash: hashToken(token), userId, expiresAt });
  cookiesOut.push({
    kind: 'set',
    name: SESSION_COOKIE,
    value: token,
    maxAgeSec: config.sessionDays * 86400,
  });
  return token;
}

export async function endSession(req: NextRequest, cookiesOut: CookieOp[]) {
  const authHeader = req.headers.get('authorization');
  const token =
    req.cookies.get(SESSION_COOKIE)?.value ||
    (authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null);
  if (token) await Session.deleteOne({ tokenHash: hashToken(token) });
  cookiesOut.push({ kind: 'clear', name: SESSION_COOKIE });
}

export async function createGuest() {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const handle = `Guest_${crypto.randomBytes(3).toString('hex')}`;
    try {
      return await User.create({ handle, handleKey: handle.toLowerCase(), isGuest: true });
    } catch (err: any) {
      if (err?.code !== 11000) throw err;
    }
  }
  throw new Error('Could not allocate guest handle');
}

export async function resolveSession(req: NextRequest) {
  const cookiesOut: CookieOp[] = [];
  const authHeader = req.headers.get('authorization');
  const rawToken =
    req.cookies.get(SESSION_COOKIE)?.value ||
    (authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null);

  let user: any = null;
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
    await startSession(cookiesOut, user._id);
  }

  return { user, cookiesOut };
}

export function applyCookies(res: NextResponse, cookiesOut: CookieOp[]) {
  for (const op of cookiesOut) {
    if (op.kind === 'set') {
      res.cookies.set(op.name, op.value, {
        httpOnly: true,
        sameSite: 'lax',
        secure: config.secureCookies,
        maxAge: op.maxAgeSec,
        path: '/',
      });
    } else {
      res.cookies.set(op.name, '', { maxAge: 0, path: '/' });
    }
  }
  return res;
}
