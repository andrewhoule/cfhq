import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const port = 8090;
function available() {
  return new Promise((done, reject) => {
    const server = createServer();
    server.once('error', error => error.code === 'EADDRINUSE' ? done(false) : reject(error));
    server.listen(port, () => server.close(() => done(true)));
  });
}

function orphanedEleventy() {
  if (process.platform !== 'linux') return;
  try {
    const listener = execFileSync('ss', ['-Hltnp', 'sport = :8090'], { encoding: 'utf8' });
    const pid = Number(listener.match(/pid=(\d+)/)?.[1]);
    if (!pid || realpathSync(`/proc/${pid}/cwd`) !== process.cwd()) return;
    const [, script, ...args] = readFileSync(`/proc/${pid}/cmdline`, 'utf8').split('\0');
    if (realpathSync(resolve(script)) !== realpathSync('node_modules/.bin/eleventy')
      || !args.includes('--serve') || !args.includes('--port=8090')) return;
    const parent = readFileSync(`/proc/${pid}/status`, 'utf8').match(/^PPid:\s+(\d+)/m)?.[1];
    if (parent === '1' || readFileSync(`/proc/${parent}/comm`, 'utf8').trim() === 'systemd') return pid;
  } catch {
    // Leave the listener alone if its identity or parent cannot be verified.
  }
}

if (!await available()) {
  const pid = orphanedEleventy();
  if (pid) {
    console.log(`Stopping orphaned Eleventy server on port ${port}.`);
    process.kill(pid, 'SIGTERM');
    for (let i = 0; i < 30 && !await available(); i++) await delay(100);
  }
  if (!await available()) {
    console.error(`Port ${port} is already in use. Stop the existing server before running npm start.`);
    process.exitCode = 1;
  }
}
