import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import fs from 'fs-extra';
import { makeProject, startServer } from './helpers/serverProcess.js';
import { setDataDir } from '../server/storage.js';
import { initShareService, startShare, stopShare, getShareStatus, updateShareSettings,
  attemptRemoteLogin, isRemoteAuthenticated } from '../server/shareService.js';

async function until(check, timeout = 1500) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (await check()) return;
    await delay(10);
  }
  throw new Error('Timed out waiting for fake tunnel process');
}

async function setup(t, mode) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'curator-tunnel-'));
  const originalPath = process.env.PATH;
  const marker = path.join(dir, 'processes.jsonl');
  await fs.writeFile(path.join(dir, 'cloudflared'), `#!${process.execPath}
const fs = require('node:fs');
if (process.argv.includes('--version')) process.exit(0);
const marker = ${JSON.stringify(marker)};
fs.appendFileSync(marker, JSON.stringify({ pid: process.pid, args: process.argv.slice(2) }) + '\\n');
if (${JSON.stringify(mode)} === 'ignore-term') process.on('SIGTERM', () => {});
if (${JSON.stringify(mode)} === 'split') {
  process.stdout.write('https://split-');
  setTimeout(() => process.stdout.write('curator.trycloudflare.com\\n'), 25);
} else if (${JSON.stringify(mode)} !== 'wait') {
  process.stdout.write('https://running-curator.trycloudflare.com\\n');
}
setInterval(() => {}, 1000);
`, { mode: 0o755 });
  process.env.PATH = `${dir}${path.delimiter}${originalPath}`;
  setDataDir(path.join(dir, 'data'));
  await initShareService();
  t.after(async () => {
    stopShare();
    process.env.PATH = originalPath;
    if (await fs.pathExists(marker)) {
      for (const line of (await fs.readFile(marker, 'utf8')).trim().split('\n')) {
        try { process.kill(JSON.parse(line).pid, 'SIGKILL'); } catch { /* already exited */ }
      }
    }
    await fs.remove(dir);
  });
  return { dir, marker };
}

test('cloudflared startup accepts a URL split across output chunks and targets the backend port', async t => {
  const { marker } = await setup(t, 'split');
  const status = await startShare();
  assert.equal(status.tunnelUrl, 'https://split-curator.trycloudflare.com');
  const entry = JSON.parse((await fs.readFile(marker, 'utf8')).trim());
  assert.deepEqual(entry.args, ['tunnel', '--no-autoupdate', '--url', 'http://127.0.0.1:3001']);
});

test('stopping during startup promptly settles all start callers and cannot revive sharing', async t => {
  const { marker } = await setup(t, 'wait');
  const first = startShare().then(() => 'resolved', () => 'cancelled');
  await until(() => fs.pathExists(marker));
  const second = startShare().then(() => 'resolved', () => 'cancelled');
  stopShare();
  const outcome = await Promise.race([Promise.all([first, second]), delay(300).then(() => 'pending')]);
  assert.deepEqual(outcome, ['cancelled', 'cancelled']);
  assert.equal(getShareStatus().shareEnabled, false);
  assert.equal(getShareStatus().tunnelUrl, '');
});

test('unexpected tunnel exit revokes sessions so they cannot authenticate after restarting', async t => {
  const { marker } = await setup(t, 'normal');
  await updateShareSettings({ accessCode: 'OWNER2026' });
  await startShare();
  const req = { headers: { host: 'running-curator.trycloudflare.com', 'cf-connecting-ip': '198.51.100.1' } };
  const login = attemptRemoteLogin(req, 'OWNER2026');
  req.headers.authorization = `Bearer ${login.token}`;
  assert.equal(isRemoteAuthenticated(req), true);
  const entry = JSON.parse((await fs.readFile(marker, 'utf8')).trim());
  process.kill(entry.pid, 'SIGTERM');
  await until(() => !getShareStatus().shareEnabled);
  assert.equal(getShareStatus().activeSessionCount, 0);
  await startShare();
  assert.equal(isRemoteAuthenticated(req), false);
});

test('backend shutdown waits until even a tunnel ignoring SIGTERM has terminated', async t => {
  const { marker } = await setup(t, 'ignore-term');
  const { project, elsewhere } = await makeProject(t);
  const previousAutoShare = process.env.AUTO_SHARE;
  process.env.AUTO_SHARE = '1';
  let server;
  try {
    server = await startServer(t, project, elsewhere);
  } finally {
    if (previousAutoShare === undefined) delete process.env.AUTO_SHARE;
    else process.env.AUTO_SHARE = previousAutoShare;
  }
  await until(async () => (await fetch(`${server.url}/api/share/status`)).json().then(status => status.status === 'running'));
  const entry = JSON.parse((await fs.readFile(marker, 'utf8')).trim());
  const exited = new Promise(resolve => server.child.once('exit', resolve));
  server.child.kill('SIGTERM');
  await exited;
  assert.throws(() => process.kill(entry.pid, 0), { code: 'ESRCH' });
});
