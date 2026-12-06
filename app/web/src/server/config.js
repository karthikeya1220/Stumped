const flag = (name, fallback = false) => {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  return ['1', 'true', 'yes', 'on'].includes(raw.toLowerCase());
};

export const config = {
  mongoUri: process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/stumped',
  sessionDays: Number(process.env.SESSION_DAYS ?? 30),
  secureCookies: flag('COOKIE_SECURE', process.env.NODE_ENV === 'production'),
  istOffsetMs: 330 * 60 * 1000,
};
