/**
 * Accounts and sessions backed by MongoDB.
 *
 * Passwords use scrypt with a per-user salt. Session tokens are random, stored
 * only as SHA-256 hashes, and travel in an HttpOnly, SameSite=Lax cookie (or
 * Bearer header for cross-origin Next.js dev). Every visitor gets a guest account
 * so progress is never lost to a refresh; registering upgrades that guest row.
 */
import crypto from 'node:crypto';
import { config } from './config.js';
import {
  AuctionRun,
  BlitzRun,
  DailyRun,
  QuestProgress,
  Session,
  Sweep,
  TitleRun,
  User,
} from './models/index.js';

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

function cookieHeader(token, expiresAt) {
  const parts = [
    `${SESSION_COOKIE}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.floor((expiresAt.getTime() - Date.now()) / 1000)}`,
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
  return req.cookies?.[SESSION_COOKIE] || parseCookies(req.headers.cookie)[SESSION_COOKIE];
}

export async function userFromRequest(req) {
  const token = sessionTokenFromRequest(req);
  if (!token) return null;
  const hash = tokenHash(token);
  const sess = await Session.findOne({ tokenHash: hash }).lean();
  if (!sess) return null;
  if (sess.expiresAt <= new Date()) {
    await Session.deleteOne({ _id: sess._id });
    return null;
  }
  return User.findById(sess.userId).lean();
}

export async function startSession(res, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + config.sessionDays * DAY_MS);
  await Session.create({ tokenHash: tokenHash(token), userId, expiresAt });
  res.setHeader('Set-Cookie', cookieHeader(token, expiresAt));
  res.setHeader('X-Session-Token', token);
  return token;
}

export async function endSession(req, res) {
  const token = sessionTokenFromRequest(req);
  if (token) await Session.deleteOne({ tokenHash: tokenHash(token) });
  res.setHeader('Set-Cookie', clearCookieHeader());
}

export async function createGuest() {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const handle = `Guest_${crypto.randomBytes(3).toString('hex')}`;
    try {
      const user = await User.create({
        handle,
        handleKey: handle.toLowerCase(),
        isGuest: true,
      });
      return user.toObject();
    } catch (error) {
      if (error?.code !== 11000) throw error;
    }
  }
  throw new Error('Could not allocate a guest handle');
}

async function copyIgnoreDuplicates(Model, docs) {
  if (!docs.length) return;
  try {
    await Model.insertMany(docs, { ordered: false });
  } catch (err) {
    if (err?.code !== 11000 && !err?.writeErrors) throw err;
  }
}

/** Copy a guest's progress onto the account they just signed in to. */
async function adoptGuestProgress(guestId, accountId) {
  const [runs, sweeps, quests, titleRun, auctionRun, blitzRun] = await Promise.all([
    DailyRun.find({ userId: guestId }).lean(),
    Sweep.find({ userId: guestId }).lean(),
    QuestProgress.find({ userId: guestId }).lean(),
    TitleRun.findOne({ userId: guestId }).lean(),
    AuctionRun.findOne({ userId: guestId }).lean(),
    BlitzRun.findOne({ userId: guestId }).lean(),
  ]);

  await Promise.all([
    copyIgnoreDuplicates(
      DailyRun,
      runs.map(({ _id, createdAt, updatedAt, ...rest }) => ({ ...rest, userId: accountId })),
    ),
    copyIgnoreDuplicates(
      Sweep,
      sweeps.map(({ _id, ...rest }) => ({ ...rest, userId: accountId })),
    ),
    copyIgnoreDuplicates(
      QuestProgress,
      quests.map(({ _id, ...rest }) => ({ ...rest, userId: accountId })),
    ),
  ]);

  if (titleRun) {
    const { _id, createdAt, updatedAt, ...rest } = titleRun;
    await TitleRun.updateOne({ userId: accountId }, { $set: { ...rest, userId: accountId } }, { upsert: true });
  }
  if (auctionRun) {
    const { _id, createdAt, updatedAt, ...rest } = auctionRun;
    await AuctionRun.updateOne({ userId: accountId }, { $set: { ...rest, userId: accountId } }, { upsert: true });
  }
  if (blitzRun) {
    const { _id, createdAt, updatedAt, ...rest } = blitzRun;
    await BlitzRun.updateOne({ userId: accountId }, { $set: { ...rest, userId: accountId } }, { upsert: true });
  }
}

export async function createAccount({ handle, email, password, guestId }) {
  const passwordHash = hashPassword(password);
  if (guestId) {
    const updated = await User.findOneAndUpdate(
      { _id: guestId, isGuest: true },
      {
        $set: {
          handle,
          handleKey: handle.toLowerCase(),
          email,
          passwordHash,
          isGuest: false,
        },
      },
      { new: true },
    ).lean();
    if (updated) return updated;
  }
  const user = await User.create({
    handle,
    handleKey: handle.toLowerCase(),
    email,
    passwordHash,
    isGuest: false,
  });
  return user.toObject();
}

export async function login({ email, password, currentUser }) {
  const account = await User.findOne({ email }).lean();
  if (!account || !verifyPassword(password, account.passwordHash)) return null;

  if (currentUser && currentUser.isGuest && String(currentUser._id) !== String(account._id)) {
    await adoptGuestProgress(currentUser._id, account._id);
  }
  return account;
}
