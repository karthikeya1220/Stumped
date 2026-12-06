import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync, spawn } from 'node:child_process';

const root = path.dirname(fileURLToPath(import.meta.url));

function portOpen(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const socket = net.createConnection({ port, host });
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => resolve(false));
  });
}

async function ensureMongo() {
  if (await portOpen(27017)) return;
  console.log('[db] Starting MongoDB...');
  try {
    execSync('brew services start mongodb-community', { stdio: 'inherit' });
  } catch {
    console.warn('[db] Could not auto-start MongoDB via brew; make sure mongod is running on port 27017.');
  }
}

await ensureMongo();

const web = spawn('npm', ['run', 'dev'], { cwd: path.join(root, 'web'), stdio: 'inherit', env: process.env });

const shutdown = () => {
  web.kill('SIGTERM');
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

web.on('exit', (code) => {
  process.exit(code ?? 0);
});
