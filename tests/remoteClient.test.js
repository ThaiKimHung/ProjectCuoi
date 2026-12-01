import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setApiBaseUrl, getApiBaseUrl, getShareToken, setShareToken, loginRemoteShare, logoutRemoteShare, photoImageUrl, fetchShareStatus, fetchConfig } from '../client/src/api.js';

const storage = new Map();
globalThis.sessionStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) };

test('remote login persists a token, sends it to API and includes it in photo URLs', async () => {
  storage.clear();
  setApiBaseUrl('https://example.test/path/');
  assert.equal(getApiBaseUrl(), 'https://example.test');
  globalThis.fetch = async (url, options) => {
    if (url.endsWith('/login')) return new Response(JSON.stringify({ token: 'secret' }), { headers: { 'content-type': 'application/json' } });
    assert.equal(options.headers.Authorization, 'Bearer secret');
    return new Response(JSON.stringify({ shareEnabled: true }), { headers: { 'content-type': 'application/json' } });
  };
  await loginRemoteShare('password');
  assert.equal(getShareToken(), 'secret');
  assert.equal((await fetchShareStatus()).shareEnabled, true);
  assert.equal(new URL(photoImageUrl('preview', { relPath: 'a.jpg' })).searchParams.get('st'), 'secret');
  setApiBaseUrl('https://other.test');
  assert.equal(getShareToken(), '');
});

test('HTML fallback cannot be mistaken for a successful login', async () => {
  storage.clear();
  setApiBaseUrl('https://example.test');
  globalThis.fetch = async () => new Response('<html>app</html>', { headers: { 'content-type': 'text/html' } });
  await assert.rejects(loginRemoteShare('password'), /máy chủ|API/i);
  assert.equal(getShareToken(), '');
});

test('logout clears local token even if the server is offline', async () => {
  storage.clear();
  setApiBaseUrl('https://example.test');
  globalThis.fetch = async () => new Response(JSON.stringify({ token: 'secret' }), { headers: { 'content-type': 'application/json' } });
  await loginRemoteShare('password');
  globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
  await assert.rejects(logoutRemoteShare());
  assert.equal(getShareToken(), '');
});

test('a delayed 401 from an old session cannot erase a new login', async () => {
  storage.clear();
  setApiBaseUrl('https://example.test');
  setShareToken('old-session');
  let respond;
  globalThis.fetch = () => new Promise(resolve => { respond = resolve; });
  const pending = fetchConfig();
  setShareToken('new-session');
  respond(new Response(JSON.stringify({ code: 'SHARE_AUTH_REQUIRED' }), {
    status: 401, headers: { 'content-type': 'application/json' },
  }));
  await assert.rejects(pending);
  assert.equal(getShareToken(), 'new-session');
});

test('a delayed logout response cannot erase a later login', async () => {
  storage.clear();
  setApiBaseUrl('https://example.test');
  setShareToken('old-session');
  let respond;
  globalThis.fetch = () => new Promise(resolve => { respond = resolve; });
  const pending = logoutRemoteShare();
  setShareToken('new-session');
  respond(new Response(JSON.stringify({ success: true }), { headers: { 'content-type': 'application/json' } }));
  await pending;
  assert.equal(getShareToken(), 'new-session');
});
