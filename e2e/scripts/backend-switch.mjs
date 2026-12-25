#!/usr/bin/env node
// Stops and starts the local test backend for a flow that checks a lost connection (39). Maestro
// can't run a command in the middle of a flow, only make HTTP calls (runScript), so this answers
// them. scripts/run.sh starts it for each try of a flow that uses flows/scripts/backend-switch.js,
// and after the try, pass or fail, stops it and runs `restore`: the next flow always meets a
// healthy backend.
//
//   node backend-switch.mjs serve      HTTP on 127.0.0.1:$E2E_SWITCH_PORT (default 3999), until
//                                      SIGTERM or SIGINT, which start the backend again if it
//                                      stopped it.
//     GET  /       200 { ready: true, backend } once it knows how to start this backend again;
//                  503 { ready: false, reason } when it doesn't (then it stops nothing)
//     POST /stop   stops the backend; 200 once its port refuses connections
//     POST /start  starts it again; 200 once /health/ready answers
//   node backend-switch.mjs restore    exits 0 once the backend is healthy, starting it again
//                                      (as the switch saved) when it is down; 1 if it can't.
//
// Why the process is stopped: the app's requests have no timeout of their own, so a paused
// backend would leave a screen loading for about a minute, while a stopped one refuses at once,
// as an unreachable server does. The app's API address is built into the app, so nothing can be
// put in front of it without standing in every flow's way.
//
// It only stops what it can start again: the process listening on E2E_API's port must be
// `node … <script>.js` (the workflow starts `node dist/main.js` in the backend's folder) with a
// .env in its folder. It starts again as the workflow started it: that .env sourced, the same
// command, in the same folder, its output appended to $OUT/backend.log. Local only.
import { execFileSync, spawn } from 'node:child_process';
import { closeSync, existsSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';

const API = (process.env.E2E_API ?? 'http://localhost:3000/v1').replace(/\/+$/, '');
const SWITCH_PORT = Number(process.env.E2E_SWITCH_PORT ?? 3999);
// Where the switch keeps how to start the backend again, for `restore` (it outlives the switch).
const STATE = process.env.E2E_SWITCH_STATE ?? join(tmpdir(), 'ecc-e2e-backend-switch.json');
const LOG = process.env.OUT ? join(process.env.OUT, 'backend.log') : null;
const STOP_TIMEOUT_MS = 20_000;
const START_TIMEOUT_MS = 120_000;

const log = (...parts) => process.stderr.write(`[backend-switch] ${parts.join(' ')}\n`);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '::1', '[::1]'];
const api = new URL(API);
if (!LOCAL_HOSTS.includes(api.hostname)) {
  log(`E2E_API must be a local address, got ${API}`);
  process.exit(1);
}
const PORT = Number(api.port || 80);
const HEALTH = `${API}/health/ready`;

// ── The backend ──────────────────────────────────────────────────────────────────────────────
/** A command's output, or '' when it fails (lsof answers 1 when it finds nothing). */
function output(command, args) {
  try {
    return execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

/** The one process listening on the API's port: a pid, null for none, NaN for several. */
function listener() {
  const pids = [...new Set(output('lsof', ['-nP', `-iTCP:${PORT}`, '-sTCP:LISTEN', '-t']).split('\n').filter(Boolean))];
  if (pids.length === 0) return null;
  return pids.length === 1 ? Number(pids[0]) : NaN;
}

/** How to start the listening backend again: { recipe } or { reason }. */
function recipeOf(pid) {
  if (pid === null) return { reason: `nothing listens on port ${PORT}` };
  if (Number.isNaN(pid)) return { reason: `several processes listen on port ${PORT}` };
  const cwd = output('lsof', ['-a', '-p', String(pid), '-d', 'cwd', '-Fn'])
    .split('\n')
    .find((line) => line.startsWith('n'))
    ?.slice(1);
  const command = output('ps', ['-o', 'command=', '-p', String(pid)]);
  if (!cwd || !command) return { reason: `can't read process ${pid}` };
  const argv = command.split(/\s+/);
  const script = argv[argv.length - 1];
  if (basename(argv[0]) !== 'node' || argv.length < 2 || !/\.[cm]?js$/.test(script)) {
    return { reason: `the backend must run as "node <script>.js", not "${command}"` };
  }
  if (!existsSync(resolve(cwd, script))) return { reason: `no ${script} in ${cwd}` };
  if (!existsSync(join(cwd, '.env'))) return { reason: `no .env in ${cwd}` };
  return { recipe: { cwd, argv } };
}

const readState = () => {
  try {
    return JSON.parse(readFileSync(STATE, 'utf8'));
  } catch {
    return null;
  }
};

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === 'EPERM';
  }
}

/** Whether anything accepts connections on the API's port. */
function portOpen() {
  return new Promise((done) => {
    const socket = connect({ host: api.hostname.replace(/^\[|\]$/g, ''), port: PORT });
    socket.setTimeout(2000);
    socket.once('connect', () => {
      socket.destroy();
      done(true);
    });
    socket.once('timeout', () => {
      socket.destroy();
      done(true);
    });
    socket.once('error', () => done(false));
  });
}

async function healthy() {
  try {
    return (await fetch(HEALTH, { signal: AbortSignal.timeout(3000) })).ok;
  } catch {
    return false;
  }
}

/** Stops the backend: SIGTERM, then SIGKILL; resolves once its port refuses connections. */
async function stopBackend() {
  if (!(await portOpen())) return 'already down';
  const pid = listener();
  const { recipe, reason } = recipeOf(pid);
  if (!recipe) throw new Error(`won't stop a backend it can't start again: ${reason}`);
  writeFileSync(STATE, JSON.stringify({ recipe, stoppedPid: pid, at: new Date().toISOString() }));
  log(`stopping the backend (pid ${pid}, ${recipe.argv.join(' ')} in ${recipe.cwd})`);
  process.kill(pid, 'SIGTERM');
  const started = Date.now();
  let killed = false;
  while (Date.now() - started < STOP_TIMEOUT_MS) {
    if (!alive(pid) && !(await portOpen())) return 'stopped';
    if (!killed && Date.now() - started > STOP_TIMEOUT_MS / 2) {
      log('still running: SIGKILL');
      process.kill(pid, 'SIGKILL');
      killed = true;
    }
    await sleep(250);
  }
  throw new Error(`the backend (pid ${pid}) did not stop`);
}

/** Starts the backend as it was started; resolves once /health/ready answers. */
async function startBackend() {
  if (await healthy()) {
    rmSync(STATE, { force: true });
    return 'already up';
  }
  let exited = null;
  if (!(await portOpen())) {
    const recipe = readState()?.recipe;
    if (!recipe) throw new Error('the backend is down and there is no record of how it was started');
    log(`starting the backend: ${recipe.argv.join(' ')} in ${recipe.cwd}${LOG ? `, output to ${LOG}` : ''}`);
    const out = LOG ? openSync(LOG, 'a') : 'ignore';
    // As the workflow starts it: `set -a; . ./.env; set +a`, then the same command.
    const child = spawn('/bin/bash', ['-c', 'set -a; . ./.env; set +a; exec "$@"', 'backend', ...recipe.argv], {
      cwd: recipe.cwd,
      detached: true,
      stdio: ['ignore', out, out],
    });
    child.once('exit', (code, signal) => {
      exited = signal ?? code;
    });
    child.unref();
    if (typeof out === 'number') closeSync(out);
  }
  const started = Date.now();
  while (Date.now() - started < START_TIMEOUT_MS) {
    if (await healthy()) {
      rmSync(STATE, { force: true });
      log(`the backend is up (${Math.round((Date.now() - started) / 1000)}s)`);
      return 'started';
    }
    if (exited !== null) throw new Error(`the backend exited (${exited}) while starting${LOG ? `: see ${LOG}` : ''}`);
    await sleep(500);
  }
  throw new Error(`the backend did not answer ${HEALTH} within ${START_TIMEOUT_MS / 1000}s`);
}

// ── restore ──────────────────────────────────────────────────────────────────────────────────
const mode = process.argv[2];
if (mode === 'restore') {
  try {
    log(`backend ${await startBackend()}`);
    process.exit(0);
  } catch (err) {
    log(`error: ${err.message}`);
    process.exit(1);
  }
}
if (mode !== 'serve') {
  log('usage: backend-switch.mjs serve | restore');
  process.exit(2);
}

// ── serve ────────────────────────────────────────────────────────────────────────────────────
let stoppedByMe = false;
// One change at a time: a second request waits for the first.
let queue = Promise.resolve();
const serial = (task) => {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
};

async function status() {
  if (await portOpen()) {
    const { recipe, reason } = recipeOf(listener());
    return recipe ? { ready: true, backend: 'up' } : { ready: false, backend: 'up', reason };
  }
  return readState()?.recipe
    ? { ready: true, backend: 'down' }
    : { ready: false, backend: 'down', reason: 'the backend is down and there is no record of how it was started' };
}

const server = createServer((req, res) => {
  const send = (code, body) => {
    res.writeHead(code, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  const route = `${req.method} ${req.url}`;
  const handle =
    route === 'GET /'
      ? () => status().then((s) => send(s.ready ? 200 : 503, s))
      : route === 'POST /stop'
        ? () =>
            stopBackend().then((result) => {
              stoppedByMe = true;
              send(200, { backend: 'down', result });
            })
        : route === 'POST /start'
          ? () =>
              startBackend().then((result) => {
                stoppedByMe = false;
                send(200, { backend: 'up', result });
              })
          : null;
  if (!handle) return send(404, { error: `no ${route}` });
  log(route);
  req.resume();
  serial(handle).catch((err) => {
    log(`error: ${err.message}`);
    send(500, { error: err.message });
  });
});

let closing = false;
async function shutDown(signal) {
  if (closing) return;
  closing = true;
  log(`${signal}: closing`);
  server.close();
  let code = 0;
  await serial(async () => {
    // Stopped here and not started yet (a flow that failed mid-way), or found down with a record.
    if (stoppedByMe || (!(await portOpen()) && readState()?.recipe)) {
      try {
        log(`backend ${await startBackend()}`);
      } catch (err) {
        log(`error: ${err.message}`);
        code = 1;
      }
    }
  });
  process.exit(code);
}
process.on('SIGTERM', () => void shutDown('SIGTERM'));
process.on('SIGINT', () => void shutDown('SIGINT'));

server.listen(SWITCH_PORT, '127.0.0.1', () => log(`listening on http://127.0.0.1:${SWITCH_PORT} for ${API}`));
