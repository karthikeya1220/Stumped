import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const webOutDir = path.join(ROOT, 'web', 'out');
const defaultPublicDir = fs.existsSync(path.join(webOutDir, 'index.html'))
  ? webOutDir
  : path.join(ROOT, 'public');

const flag = (name, fallback = false) => {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  return ['1', 'true', 'yes', 'on'].includes(raw.toLowerCase());
};

export const config = {
  port: Number(process.env.PORT ?? 3000),
  mongoUri: process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/stumped',
  publicDir: process.env.PUBLIC_DIR ?? defaultPublicDir,
  sessionDays: Number(process.env.SESSION_DAYS ?? 30),
  secureCookies: flag('COOKIE_SECURE', process.env.NODE_ENV === 'production'),
  trustProxy: flag('TRUST_PROXY', false),
  /** IST is the cricket calendar: dailies roll over at midnight IST. */
  istOffsetMs: 330 * 60 * 1000,
  allowedOrigins: (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean),
};
