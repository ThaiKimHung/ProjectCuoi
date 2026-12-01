import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import fs from 'fs-extra';
import viteConfig from '../client/vite.config.js';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('Vite uses configured backend/dev ports and refuses to silently switch to another dev port', () => {
  const previousPort = process.env.PORT;
  const previousVite = process.env.VITE_DEV_PORT;
  try {
    process.env.PORT = '43210';
    process.env.VITE_DEV_PORT = '43211';
    const config = typeof viteConfig === 'function' ? viteConfig({ mode: 'development' }) : viteConfig;
    assert.equal(config.server.proxy['/api'].target, 'http://127.0.0.1:43210');
    assert.equal(config.server.port, 43211);
    assert.equal(config.server.strictPort, true);
  } finally {
    if (previousPort === undefined) delete process.env.PORT; else process.env.PORT = previousPort;
    if (previousVite === undefined) delete process.env.VITE_DEV_PORT; else process.env.VITE_DEV_PORT = previousVite;
  }
});

test('dev:share sets AUTO_SHARE portably and shuts down the backend when the client exits', async t => {
  const sandbox = await fs.mkdtemp(path.join(os.tmpdir(), 'curator-dev-'));
  t.after(() => fs.remove(sandbox));
  const pkg = await fs.readJson(path.join(repo, 'package.json'));
  const scripts = { ...pkg.scripts, server: 'node fixture-server.cjs', client: 'node fixture-client.cjs' };
  await fs.writeJson(path.join(sandbox, 'package.json'), { type: 'module', scripts });
  if (await fs.pathExists(path.join(repo, 'scripts'))) await fs.copy(path.join(repo, 'scripts'), path.join(sandbox, 'scripts'));
  await fs.symlink(path.join(repo, 'node_modules'), path.join(sandbox, 'node_modules'), 'dir');
  await fs.writeFile(path.join(sandbox, 'fixture-server.cjs'), `
    const fs = require('fs');
    fs.writeFileSync('started', process.env.AUTO_SHARE || 'missing');
    process.on('SIGTERM', () => { fs.writeFileSync('stopped', 'yes'); process.exit(0); });
    setInterval(() => {}, 1000);
  `);
  await fs.writeFile(path.join(sandbox, 'fixture-client.cjs'), `
    const fs = require('fs');
    const timer = setInterval(() => { if (fs.existsSync('started')) { clearInterval(timer); process.exit(42); } }, 10);
  `);
  const child = spawn(process.execPath, [path.join(repo, 'node_modules', 'concurrently', 'dist', 'bin', 'concurrently.js'),
    '--kill-others', 'npm run dev:share'], { cwd: sandbox, env: { ...process.env, AUTO_SHARE: '' } });
  t.after(() => { if (child.exitCode === null) child.kill('SIGTERM'); });
  let output = '';
  child.stdout.on('data', chunk => { output += chunk; });
  child.stderr.on('data', chunk => { output += chunk; });
  const code = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => { child.kill('SIGTERM'); reject(new Error(`dev did not stop: ${output}`)); }, 8000);
    child.once('exit', result => { clearTimeout(timer); resolve(result); });
    child.once('error', error => { clearTimeout(timer); reject(error); });
  });
  assert.equal(code, 1, output);
  assert.equal(await fs.readFile(path.join(sandbox, 'started'), 'utf8'), '1');
  assert.equal(await fs.readFile(path.join(sandbox, 'stopped'), 'utf8'), 'yes');
});
