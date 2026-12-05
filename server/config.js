import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const flag = (name, fallback = false) => {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  return ['1', 'true', 'yes', 'on'].includes(raw.toLowerCase());
};

export const config = {
  port: Number(process.env.PORT ?? 3000),
  dbPath: process.env.DB_PATH ?? path.join(ROOT, 'data', 'dugoutdle.db'),
  publicDir: path.join(ROOT, 'public'),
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
