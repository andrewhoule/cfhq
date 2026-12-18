import { spawn, spawnSync } from 'node:child_process';
import net from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const binary = spawnSync('which', ['mailhog'], { encoding: 'utf8' }).stdout.trim();
if (!binary) throw new Error('MailHog is not installed or is not on PATH.');

const isMailHogCommand = (command) => /(?:^|\/)mailhog\s+-ui-bind-addr\b/.test(command);
const getMailHogProcesses = () => {
  const result = spawnSync('ps', ['-eo', 'pid=,args='], { encoding: 'utf8' });
  if (result.status !== 0) throw new Error('Could not inspect running processes to restart MailHog.');
  return result.stdout.split('\n').flatMap((line) => {
    const match = line.trim().match(/^(\d+)\s+(.+)$/);
    return match && isMailHogCommand(match[2]) ? [{ pid: Number(match[1]), command: match[2] }] : [];
  });
};

const existing = getMailHogProcesses();
for (const running of existing) {
  if (running.pid !== process.pid) process.kill(running.pid, 'SIGTERM');
}

for (let attempt = 0; attempt < 20 && getMailHogProcesses().length; attempt++) await delay(100);
for (const running of getMailHogProcesses()) {
  if (running.pid !== process.pid) process.kill(running.pid, 'SIGKILL');
}

function parsePort(value, fallback, name) {
  const port = Number(value || fallback);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`${name} must be a valid TCP port.`);
  return port;
}

function canBind(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.listen(port, '127.0.0.1', () => server.close(() => resolve(true)));
  });
}

const smtpPort = parsePort(process.env.MAILHOG_SMTP_PORT, 1026, 'MAILHOG_SMTP_PORT');
if (!await canBind(smtpPort)) throw new Error(`MailHog SMTP port ${smtpPort} is already in use.`);

const configuredHttpPort = process.env.MAILHOG_HTTP_PORT;
let httpPort = parsePort(configuredHttpPort, 8026, 'MAILHOG_HTTP_PORT');
if (!configuredHttpPort) {
  while (httpPort < 8037 && !await canBind(httpPort)) httpPort++;
}
if (!await canBind(httpPort)) throw new Error(`MailHog web port ${httpPort} is already in use. Set MAILHOG_HTTP_PORT to another available port.`);

const child = spawn(binary, [
  '-ui-bind-addr', `127.0.0.1:${httpPort}`,
  '-api-bind-addr', `127.0.0.1:${httpPort}`,
  '-smtp-bind-addr', `127.0.0.1:${smtpPort}`,
], { detached: true, stdio: 'ignore' });
child.unref();

const url = `http://127.0.0.1:${httpPort}`;
let ready = false;
for (let attempt = 0; attempt < 40; attempt++) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(500) });
    if (response.ok) {
      ready = true;
      break;
    }
  } catch {}
  await delay(250);
}

if (!ready) {
  try { process.kill(child.pid, 'SIGTERM'); } catch {}
  throw new Error(`MailHog did not start. Check whether ports ${httpPort} and ${smtpPort} are available.`);
}

const openCli = fileURLToPath(new URL('../node_modules/.bin/open-cli', import.meta.url));
const browser = spawn(openCli, [url], { detached: true, stdio: 'ignore' });
browser.on('error', () => console.log(`MailHog is running at ${url}, but the browser could not be opened automatically.`));
browser.unref();
console.log(`MailHog restarted. Web: ${url} | SMTP: 127.0.0.1:${smtpPort}`);
