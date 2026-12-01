import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { test } from 'node:test';
import fs from 'fs-extra';
import sharp from 'sharp';
import { makeProject, startServer } from './helpers/serverProcess.js';

function request(port, pathname, { remote = false, token, method = 'GET', body } = {}) {
  return new Promise((resolve, reject) => {
    const headers = remote ? {
      host: 'shared-curator.trycloudflare.com',
      origin: 'https://curator-test.vercel.app',
      'cf-connecting-ip': '198.51.100.10',
    } : {};
    if (token) headers.authorization = `Bearer ${token}`;
    if (body !== undefined) headers['content-type'] = 'application/json';
    const req = http.request({ host: '127.0.0.1', port, path: pathname, method, headers }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString();
        resolve({ status: res.statusCode, headers: res.headers,
          data: res.headers['content-type']?.includes('application/json') ? JSON.parse(text) : text });
      });
    });
    req.on('error', reject);
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });
}

async function sharedServer(t) {
  const { project, elsewhere } = await makeProject(t);
  const { port } = await startServer(t, project, elsewhere);
  const local = (url, options) => request(port, url, options);
  const remote = (url, options) => request(port, url, { ...options, remote: true });
  const settings = await local('/api/share/settings', { method: 'POST', body: {
    accessCode: 'OWNER2026', customTunnelUrl: 'https://shared-curator.trycloudflare.com',
    vercelUrl: 'https://curator-test.vercel.app',
  } });
  assert.equal(settings.status, 200);
  assert.equal((await local('/api/share/start', { method: 'POST', body: {} })).status, 200);
  return { project, port, local, remote };
}

test('password login grants remote users full application and sharing rights; revoke and stop remove access', async t => {
  const { project, local, remote } = await sharedServer(t);
  const publicStatus = await remote('/api/share/status');
  assert.equal(publicStatus.data.authenticated, false);
  assert.equal(publicStatus.data.settings, undefined);
  for (const endpoint of ['/api/config', '/api/share/settings', '/api/share/stop', '/api/share/sessions/revoke']) {
    const res = await remote(endpoint, endpoint === '/api/config' ? {} : { method: 'POST', body: {} });
    assert.equal(res.status, 401, endpoint);
  }
  assert.equal((await remote('/api/share/login', { method: 'POST', body: { password: 'wrong' } })).status, 401);
  const login = await remote('/api/share/login', { method: 'POST', body: { password: 'OWNER2026' } });
  assert.equal(login.status, 200);
  const token = login.data.token;
  const status = await remote('/api/share/status', { token });
  assert.equal(status.data.isRemote, true);
  assert.equal(status.data.authenticated, true);
  assert.equal(status.data.settings.accessCode, 'OWNER2026');
  assert.equal(status.data.vercelShareUrl,
    'https://curator-test.vercel.app/?api=https%3A%2F%2Fshared-curator.trycloudflare.com');

  assert.equal((await remote('/api/browse-filesystem', { token })).status, 200);
  assert.equal((await remote('/api/folders/create', {
    token, method: 'POST', body: { parentRelPath: '', name: 'GuestCreated' },
  })).status, 200);
  assert.equal(await fs.pathExists(path.join(project, 'photos', 'GuestCreated')), true);
  const newRoot = path.join(project, 'another-collection');
  assert.equal((await remote('/api/config', { token, method: 'POST', body: { photosDir: newRoot } })).status, 200);
  assert.equal((await local('/api/config')).data.config.photosDir, newRoot);

  const saved = await remote('/api/share/settings', { token, method: 'POST', body: { autoStart: false } });
  assert.equal(saved.status, 200);
  assert.equal(saved.data.isRemote, true);
  assert.equal((await remote('/api/share/start', { token, method: 'POST', body: {} })).status, 200);
  assert.equal((await remote('/api/share/sessions/revoke', { token, method: 'POST' })).status, 200);
  assert.equal((await remote('/api/config', { token })).status, 401);
  const second = await remote('/api/share/login', { method: 'POST', body: { password: 'OWNER2026' } });
  const changed = await remote('/api/share/settings', {
    token: second.data.token, method: 'POST', body: { accessCode: 'NEWOWNER99' },
  });
  assert.equal(changed.status, 200);
  assert.equal(changed.data.authenticated, false);
  assert.equal(changed.data.settings, undefined);
  assert.equal((await remote('/api/config', { token: second.data.token })).status, 401);
  const third = await remote('/api/share/login', { method: 'POST', body: { password: 'NEWOWNER99' } });
  assert.equal(third.status, 200);
  assert.equal((await remote('/api/share/stop', { token: third.data.token, method: 'POST' })).status, 200);
  assert.equal((await remote('/api/config', { token: third.data.token })).status, 403);
  assert.equal((await local('/api/config')).status, 200);
});

test('remote photo responses are not stored by browsers or shared caches, including thumbnails', async t => {
  const { project, remote } = await sharedServer(t);
  await sharp({ create: { width: 20, height: 20, channels: 3, background: '#f0a0a0' } })
    .jpeg().toFile(path.join(project, 'photos', 'sample.jpg'));
  const login = await remote('/api/share/login', { method: 'POST', body: { password: 'OWNER2026' } });
  for (const kind of ['thumbnail', 'preview', 'original']) {
    const res = await remote(`/api/${kind}?path=sample.jpg&st=${login.data.token}`);
    assert.equal(res.status, 200, kind);
    assert.match(res.headers['cache-control'], /no-store/, kind);
    assert.doesNotMatch(res.headers['cache-control'], /public/, kind);
  }
});
