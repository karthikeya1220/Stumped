import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { config } from './config.js';
import { initDataFromDb } from './data/index.js';
import { initGridBoards } from './data/grid-boards.js';
import { initTitleRunPool } from './engine/titlerun.js';
import { sessionMiddleware } from './middleware/auth.js';
import { authRouter } from './routes/auth.js';
import { metaRouter } from './routes/meta.js';
import { gameRouter } from './routes/game.js';

const app = express();
app.disable('x-powered-by');
app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);
      if (config.corsOrigin.includes(origin) || origin.endsWith('.vercel.app')) {
        return cb(null, true);
      }
      return cb(null, false);
    },
    credentials: true,
  }),
);
app.use(cookieParser());
app.use(express.json({ limit: '64kb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, brand: 'STUMPED', db: mongoose.connection.readyState === 1, time: Date.now() });
});

app.use('/api', sessionMiddleware);
app.use('/api/auth', authRouter);
app.use('/api', metaRouter);
app.use('/api', gameRouter);

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong in the pavilion. Try again.' });
});

let readyPromise = null;

export async function getApp() {
  if (!readyPromise) {
    readyPromise = (async () => {
      if (mongoose.connection.readyState === 0) {
        await mongoose.connect(config.mongoUri);
      }
      await initDataFromDb();
      initGridBoards();
      initTitleRunPool();
      return app;
    })().catch((err) => {
      readyPromise = null;
      throw err;
    });
  }
  return readyPromise;
}
