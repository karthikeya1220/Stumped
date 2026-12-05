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

function launch(label, cwd, args) {
  const child = spawn('npm', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], env: process.env });
  const prefix = (chunk, stream) => {
    for (const line of String(chunk).split('\n')) {
      if (line) stream.write(`[${label}] ${line}\n`);
    }
  };
  child.stdout.on('data', (c) => prefix(c, process.stdout));
  child.stderr.on('data', (c) => prefix(c, process.stderr));
  return child;
}

await ensureMongo();

const api = launch('api', path.join(root, 'api'), ['run', 'dev']);
const web = launch('web', path.join(root, 'web'), ['run', 'dev']);

const shutdown = () => {
  api.kill('SIGTERM');
  web.kill('SIGTERM');
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

api.on('exit', (code) => {
  if (code && code !== 0) {
    web.kill('SIGTERM');
    process.exit(code);
  }
});

web.on('exit', (code) => {
  if (code && code !== 0) {
    api.kill('SIGTERM');
    process.exit(code);
  }
});
