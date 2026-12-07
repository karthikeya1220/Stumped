import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { config } from './config.js';
import { createGuest, startSession, userFromRequest } from './auth.js';
import { pruneSessions } from './db.js';
import { authRouter } from './routes/auth.js';
import { gameRouter } from './routes/game.js';
import { metaRouter } from './routes/meta.js';

const app = express();
if (config.trustProxy) app.set('trust proxy', 1);

app.disable('x-powered-by');
app.use((req, res, next) => {
  const origin = req.headers.origin;
  const devAndNativeOrigins = ['http://localhost:3001', 'capacitor://localhost', 'https://localhost', 'http://localhost'];
  if (origin && (devAndNativeOrigins.includes(origin) || config.allowedOrigins.includes(origin))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Expose-Headers', 'X-Session-Token');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
  }
  return next();
});
app.use(express.json({ limit: '64kb' }));

// Attach or provision a persistent guest session for every API caller.
function sessionMiddleware(req, res, next) {
  let user = userFromRequest(req);
  if (!user) {
    user = createGuest();
    startSession(res, user.id);
  }
  req.user = user;
  next();
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, time: Date.now() });
});

app.use('/api', sessionMiddleware);
app.use('/api/auth', authRouter);
app.use('/api', metaRouter);
app.use('/api', gameRouter);

// Serve static frontend from public/
fs.mkdirSync(config.publicDir, { recursive: true });
app.use(express.static(config.publicDir, { extensions: ['html'] }));

app.get('/{*splat}', (req, res, next) => {
  if (req.path.startsWith('/api')) return next();
  const indexPath = path.join(config.publicDir, 'index.html');
  if (fs.existsSync(indexPath)) return res.sendFile(indexPath);
  return res.status(404).send('Frontend not built yet.');
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong in the dugout. Try again.' });
});

pruneSessions();
const pruneTimer = setInterval(() => pruneSessions(), 60 * 60 * 1000);
pruneTimer.unref();

const server = app.listen(config.port, () => {
  console.log(`Stumped server running at http://localhost:${config.port}`);
});

export { app, server };
