import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { createGuest, startSession, userFromRequest } from './auth.js';
import { config } from './config.js';
import { initDataFromDb } from './data/index.js';
import { connectDb, isDbConnected } from './db.js';
import { authRouter } from './routes/auth.js';
import { gameRouter } from './routes/game.js';
import { metaRouter } from './routes/meta.js';

const app = express();
if (config.trustProxy) app.set('trust proxy', 1);
app.disable('x-powered-by');

const devAndNativeOrigins = [
  'http://localhost:3000',
  'http://localhost:3001',
  'http://127.0.0.1:3001',
  'capacitor://localhost',
  'https://localhost',
  'http://localhost',
];

app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);
      if (
        devAndNativeOrigins.includes(origin) ||
        config.allowedOrigins.includes(origin) ||
        origin.endsWith('.vercel.app')
      ) {
        return cb(null, true);
      }
      return cb(null, false);
    },
    credentials: true,
    exposedHeaders: ['X-Session-Token'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Clerk-Token'],
  }),
);
app.use(cookieParser());
app.use(express.json({ limit: '64kb' }));

async function sessionMiddleware(req, res, next) {
  try {
    let user = await userFromRequest(req);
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

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, brand: 'STUMPED', db: isDbConnected(), time: Date.now() });
});

app.use('/api', sessionMiddleware);
app.use('/api/auth', authRouter);
app.use('/api', metaRouter);
app.use('/api', gameRouter);

if (fs.existsSync(config.publicDir)) {
  app.use(express.static(config.publicDir, { extensions: ['html'] }));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    const indexPath = path.join(config.publicDir, 'index.html');
    if (fs.existsSync(indexPath)) return res.sendFile(indexPath);
    return next();
  });
}

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong in the dugout. Try again.' });
});

let readyPromise = null;

export async function getApp() {
  if (!readyPromise) {
    readyPromise = (async () => {
      await connectDb();
      await initDataFromDb();
      return app;
    })().catch((err) => {
      readyPromise = null;
      throw err;
    });
  }
  return readyPromise;
}
