import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import fs from 'fs-extra';
import { setDataDir } from '../server/storage.js';
import {
  initShareService,
  isRemoteRequest,
  isAllowedHost,
  isAllowedCorsOrigin,
  isRemoteAuthenticated,
  attemptRemoteLogin,
  logoutRemoteSession,
  revokeAllRemoteSessions,
  updateShareSettings,
  getShareStatus,
  __setTestShareState,
} from '../server/shareService.js';

async function setupIsolatedShare(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pc-share-test-'));
  t.after(async () => {
    await fs.remove(dir);
  });
  setDataDir(dir);
  await initShareService();
  return dir;
}

function mockReq({
  headers = {},
  query = {},
  remoteAddress = '127.0.0.1',
} = {}) {
  return {
    headers: { host: '127.0.0.1:3001', ...headers },
    query,
    socket: { remoteAddress },
  };
}

test('isRemoteRequest classifies localhost and local Vite proxy as local, and tunnel/external headers as remote', async t => {
  await setupIsolatedShare(t);

  assert.equal(isRemoteRequest(mockReq()), false);
  assert.equal(
    isRemoteRequest(mockReq({
      headers: {
        host: '127.0.0.1:3001',
        origin: 'http://localhost:5173',
        'x-forwarded-for': '127.0.0.1',
        'x-forwarded-host': 'localhost:5173',
      },
    })),
    false,
  );

  assert.equal(
    isRemoteRequest(mockReq({
      headers: {
        host: '127.0.0.1:3001',
        'cf-connecting-ip': '203.0.113.10',
        'x-forwarded-host': 'demo-wedding.trycloudflare.com',
      },
    })),
    true,
  );

  assert.equal(
    isRemoteRequest(mockReq({
      headers: {
        host: 'attacker.example:3001',
      },
    })),
    true,
  );

  assert.equal(
    isRemoteRequest(mockReq({
      headers: {
        host: '127.0.0.1:3001',
        origin: 'https://my-wedding.vercel.app',
      },
    })),
    true,
  );
});

test('isAllowedHost and isAllowedCorsOrigin enforce strict tunnel and Vercel rules', async t => {
  await setupIsolatedShare(t);

  assert.equal(isAllowedHost(mockReq({ headers: { host: 'demo.trycloudflare.com' } })), false);
  assert.equal(isAllowedCorsOrigin('https://my-wedding.vercel.app'), false);

  __setTestShareState({
    enabled: true,
    status: 'running',
    tunnelUrl: 'https://demo-wedding.trycloudflare.com',
    tunnelHost: 'demo-wedding.trycloudflare.com',
  });

  assert.equal(
    isAllowedHost(mockReq({
      headers: {
        host: 'demo-wedding.trycloudflare.com',
        'cf-connecting-ip': '203.0.113.5',
      },
    })),
    true,
  );
  assert.equal(
    isAllowedHost(mockReq({
      headers: {
        host: '127.0.0.1:3001',
        'x-forwarded-host': 'demo-wedding.trycloudflare.com',
        'cf-connecting-ip': '203.0.113.5',
      },
    })),
    true,
  );
  assert.equal(
    isAllowedHost(mockReq({
      headers: {
        host: 'other-evil.trycloudflare.com',
        'cf-connecting-ip': '203.0.113.5',
      },
    })),
    false,
  );

  assert.equal(isAllowedCorsOrigin('https://demo-wedding.trycloudflare.com'), true);
  assert.equal(isAllowedCorsOrigin('https://my-wedding.vercel.app'), true);
  assert.equal(isAllowedCorsOrigin('https://evil.example.com'), false);

  await updateShareSettings({ vercelUrl: 'https://locked-wedding.vercel.app' });
  assert.equal(isAllowedCorsOrigin('https://locked-wedding.vercel.app'), true);
  assert.equal(isAllowedCorsOrigin('https://other-project.vercel.app'), false);
});

test('remote login, token/cookie authentication, cross-origin CSRF guard, and session revocation', async t => {
  await setupIsolatedShare(t);
  await updateShareSettings({ accessCode: 'CUOI2026', vercelUrl: 'https://cuoi.vercel.app' });

  __setTestShareState({
    enabled: true,
    status: 'running',
    tunnelUrl: 'https://demo-wedding.trycloudflare.com',
    tunnelHost: 'demo-wedding.trycloudflare.com',
  });

  const remoteBaseHeaders = {
    host: 'demo-wedding.trycloudflare.com',
    'cf-connecting-ip': '198.51.100.42',
  };

  const badLogin = attemptRemoteLogin(mockReq({ headers: remoteBaseHeaders }), 'wrong-pass');
  assert.equal(badLogin.ok, false);
  assert.equal(badLogin.status, 401);

  const okLogin = attemptRemoteLogin(mockReq({ headers: remoteBaseHeaders }), 'CUOI2026');
  assert.equal(okLogin.ok, true);
  assert.ok(okLogin.token);

  // Same-origin tunnel request authenticates with cookie or Bearer or ?st=
  assert.equal(
    isRemoteAuthenticated(mockReq({
      headers: { ...remoteBaseHeaders, cookie: `pc_share_session=${okLogin.token}` },
    })),
    true,
  );
  assert.equal(
    isRemoteAuthenticated(mockReq({
      headers: { ...remoteBaseHeaders, authorization: `Bearer ${okLogin.token}` },
    })),
    true,
  );
  assert.equal(
    isRemoteAuthenticated(mockReq({
      headers: remoteBaseHeaders,
      query: { st: okLogin.token },
    })),
    true,
  );

  // Cross-origin Vercel request must NOT authenticate via ambient cookie alone (CSRF protection)
  assert.equal(
    isRemoteAuthenticated(mockReq({
      headers: {
        ...remoteBaseHeaders,
        origin: 'https://cuoi.vercel.app',
        cookie: `pc_share_session=${okLogin.token}`,
      },
    })),
    false,
  );
  assert.equal(
    isRemoteAuthenticated(mockReq({
      headers: {
        ...remoteBaseHeaders,
        origin: 'https://cuoi.vercel.app',
        authorization: `Bearer ${okLogin.token}`,
      },
    })),
    true,
  );

  assert.equal(getShareStatus().activeSessionCount, 1);

  // Logout revokes only that session
  logoutRemoteSession(mockReq({
    headers: { ...remoteBaseHeaders, authorization: `Bearer ${okLogin.token}` },
  }));
  assert.equal(
    isRemoteAuthenticated(mockReq({
      headers: { ...remoteBaseHeaders, authorization: `Bearer ${okLogin.token}` },
    })),
    false,
  );

  // Changing access code revokes all active sessions
  const secondLogin = attemptRemoteLogin(mockReq({ headers: remoteBaseHeaders }), 'CUOI2026');
  assert.equal(secondLogin.ok, true);
  await updateShareSettings({ accessCode: 'NEWCODE99' });
  assert.equal(
    isRemoteAuthenticated(mockReq({
      headers: { ...remoteBaseHeaders, authorization: `Bearer ${secondLogin.token}` },
    })),
    false,
  );
  revokeAllRemoteSessions();
});

test('attemptRemoteLogin rate-limits repeated failed attempts', async t => {
  await setupIsolatedShare(t);
  await updateShareSettings({ accessCode: 'SECRET88' });
  __setTestShareState({
    enabled: true,
    status: 'running',
    tunnelUrl: 'https://demo-wedding.trycloudflare.com',
    tunnelHost: 'demo-wedding.trycloudflare.com',
  });

  const req = mockReq({
    headers: {
      host: 'demo-wedding.trycloudflare.com',
      'cf-connecting-ip': '203.0.113.99',
    },
  });

  for (let i = 0; i < 10; i++) {
    const attempt = attemptRemoteLogin(req, 'bad');
    assert.equal(attempt.ok, false);
    assert.equal(attempt.status, 401);
  }

  const locked = attemptRemoteLogin(req, 'SECRET88');
  assert.equal(locked.ok, false);
  assert.equal(locked.status, 429);
});
