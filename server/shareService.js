import crypto from 'crypto';
import path from 'path';
import { spawn, execFile } from 'child_process';
import { promisify } from 'util';
import fs from 'fs-extra';
import { getDataDir } from './storage.js';
import { PORT } from './env.js';

const execFileAsync = promisify(execFile);

const SHARE_CONFIG_FILENAME = 'share_config.json';
const SESSION_COOKIE_NAME = 'pc_share_session';
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_SESSIONS = 50;
const RATE_WINDOW_MS = 5 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 10;
const LOCKOUT_MS = 2 * 60 * 1000;

const LOCAL_HOST_HEADER = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;
const LOCAL_ORIGIN_REGEX = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;
const VERCEL_ORIGIN_REGEX = /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.vercel\.app$/i;
const LOOPBACK_IPS = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

const ACCESS_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateAccessCode(length = 8) {
  const bytes = crypto.randomBytes(length);
  let code = '';
  for (let i = 0; i < length; i++) {
    code += ACCESS_CODE_ALPHABET[bytes[i] % ACCESS_CODE_ALPHABET.length];
  }
  return code;
}

function hashSecret(value) {
  return crypto.createHash('sha256').update(String(value || ''), 'utf8').digest();
}

function timingSafeMatch(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  return crypto.timingSafeEqual(hashSecret(a), hashSecret(b));
}

function normalizeUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.origin;
  } catch {
    return '';
  }
}

function extractHost(urlString) {
  if (!urlString) return '';
  try {
    return new URL(urlString).hostname.toLowerCase();
  } catch {
    return '';
  }
}

function parseCookies(cookieHeader) {
  const result = Object.create(null);
  if (typeof cookieHeader !== 'string' || !cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function getHeaderFirstValue(value) {
  if (Array.isArray(value)) value = value[0];
  if (typeof value !== 'string') return '';
  return value.split(',')[0].trim();
}

function stripPort(hostHeader) {
  const value = getHeaderFirstValue(hostHeader).toLowerCase();
  if (!value) return '';
  if (value.startsWith('[')) {
    const endIdx = value.indexOf(']');
    return endIdx > 0 ? value.slice(0, endIdx + 1) : value;
  }
  return value.replace(/:\d+$/, '');
}

let shareConfig = {
  autoStart: false,
  accessCode: generateAccessCode(),
  vercelUrl: '',
  customTunnelUrl: '',
};

let runtime = {
  enabled: false,
  status: 'idle', // 'idle' | 'starting' | 'running' | 'error'
  tunnelUrl: '',
  tunnelHost: '',
  targetPort: Number(PORT) || 3001,
  error: '',
  cloudflaredAvailable: null,
  childProcess: null,
};

let startOperation = null;
let shareGeneration = 0;

const sessions = new Map();
const loginAttempts = new Map();

function getConfigFilePath() {
  return path.join(getDataDir(), SHARE_CONFIG_FILENAME);
}

async function saveShareConfig() {
  await fs.ensureDir(getDataDir());
  const filePath = getConfigFilePath();
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeJson(tempPath, shareConfig, { spaces: 2 });
  await fs.move(tempPath, filePath, { overwrite: true });
}

export async function detectCloudflared() {
  if (runtime.cloudflaredAvailable !== null) return runtime.cloudflaredAvailable;
  try {
    await execFileAsync('cloudflared', ['--version'], { timeout: 2500 });
    runtime.cloudflaredAvailable = true;
  } catch {
    runtime.cloudflaredAvailable = false;
  }
  return runtime.cloudflaredAvailable;
}

export async function initShareService() {
  stopShare();
  sessions.clear();
  loginAttempts.clear();
  runtime = {
    enabled: false,
    status: 'idle',
    tunnelUrl: '',
    tunnelHost: '',
    targetPort: Number(PORT) || 3001,
    error: '',
    cloudflaredAvailable: null,
    childProcess: null,
  };

  const filePath = getConfigFilePath();
  if (await fs.pathExists(filePath)) {
    try {
      const saved = await fs.readJson(filePath);
      shareConfig = {
        autoStart: Boolean(saved?.autoStart),
        accessCode: typeof saved?.accessCode === 'string' && saved.accessCode.trim().length >= 4
          ? saved.accessCode.trim()
          : generateAccessCode(),
        vercelUrl: normalizeUrl(saved?.vercelUrl || ''),
        customTunnelUrl: normalizeUrl(saved?.customTunnelUrl || ''),
      };
    } catch {
      shareConfig = {
        autoStart: false,
        accessCode: generateAccessCode(),
        vercelUrl: '',
        customTunnelUrl: '',
      };
    }
  } else {
    shareConfig = {
      autoStart: false,
      accessCode: generateAccessCode(),
      vercelUrl: '',
      customTunnelUrl: '',
    };
  }

  await saveShareConfig();
  await detectCloudflared();
}

export function isRemoteRequest(req) {
  if (req.headers['cf-connecting-ip'] || req.headers['cf-ray']) return true;

  const forwardedHost = getHeaderFirstValue(req.headers['x-forwarded-host']);
  if (forwardedHost && !LOCAL_HOST_HEADER.test(forwardedHost)) return true;

  const forwardedFor = req.headers['x-forwarded-for'];
  if (typeof forwardedFor === 'string' && forwardedFor.trim()) {
    const ips = forwardedFor.split(',').map(ip => ip.trim()).filter(Boolean);
    if (ips.some(ip => !LOOPBACK_IPS.has(ip))) return true;
  }

  const host = getHeaderFirstValue(req.headers.host);
  if (!LOCAL_HOST_HEADER.test(host)) return true;

  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin && !LOCAL_ORIGIN_REGEX.test(origin)) return true;

  const remoteAddress = req.socket?.remoteAddress;
  if (remoteAddress && !LOOPBACK_IPS.has(remoteAddress)) return true;

  return false;
}

export function isAllowedHost(req) {
  if (!isRemoteRequest(req)) {
    return LOCAL_HOST_HEADER.test(getHeaderFirstValue(req.headers.host));
  }
  if (!runtime.enabled || !runtime.tunnelHost) return false;

  const effectiveHost = stripPort(req.headers['x-forwarded-host'] || req.headers.host);
  return Boolean(effectiveHost) && effectiveHost === runtime.tunnelHost;
}

export function isAllowedCorsOrigin(origin) {
  if (!origin) return true;
  if (LOCAL_ORIGIN_REGEX.test(origin)) return true;
  if (!runtime.enabled) return false;

  if (runtime.tunnelUrl && origin === runtime.tunnelUrl) return true;
  if (shareConfig.vercelUrl && origin === shareConfig.vercelUrl) return true;
  if (!shareConfig.vercelUrl && VERCEL_ORIGIN_REGEX.test(origin)) return true;

  return false;
}

function isCrossOriginRemote(req) {
  const origin = req.headers.origin;
  if (!origin || LOCAL_ORIGIN_REGEX.test(origin)) return false;
  if (runtime.tunnelUrl && origin === runtime.tunnelUrl) return false;
  return true;
}

function pruneSessions() {
  const now = Date.now();
  for (const [token, session] of sessions.entries()) {
    if (session.expiresAt <= now) sessions.delete(token);
  }
}

export function extractAuthToken(req) {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return { token: bearer, source: 'header' };
  }

  const xToken = req.headers['x-share-token'];
  if (typeof xToken === 'string' && xToken.trim()) {
    return { token: xToken.trim(), source: 'header' };
  }

  if (typeof req.query?.st === 'string' && req.query.st.trim()) {
    return { token: req.query.st.trim(), source: 'query' };
  }

  if (!isCrossOriginRemote(req)) {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies[SESSION_COOKIE_NAME]) {
      return { token: cookies[SESSION_COOKIE_NAME], source: 'cookie' };
    }
  }

  return { token: '', source: '' };
}

export function isRemoteAuthenticated(req) {
  if (!isRemoteRequest(req)) return true;
  if (!runtime.enabled) return false;

  pruneSessions();
  const { token } = extractAuthToken(req);
  if (!token) return false;

  const session = sessions.get(token);
  if (!session || session.expiresAt <= Date.now()) {
    sessions.delete(token);
    return false;
  }

  session.lastSeenAt = Date.now();
  return true;
}

function getClientIp(req) {
  const cfIp = getHeaderFirstValue(req.headers['cf-connecting-ip']);
  if (cfIp) return cfIp;
  const xff = getHeaderFirstValue(req.headers['x-forwarded-for']);
  if (xff) return xff;
  return req.socket?.remoteAddress || 'unknown';
}

export function attemptRemoteLogin(req, password) {
  if (!runtime.enabled) {
    return { ok: false, status: 403, error: 'Chế độ chia sẻ từ xa hiện đang tắt.' };
  }

  const ip = getClientIp(req);
  const now = Date.now();
  const record = loginAttempts.get(ip) || { count: 0, windowStart: now, lockedUntil: 0 };

  if (record.lockedUntil > now) {
    const waitSec = Math.ceil((record.lockedUntil - now) / 1000);
    return {
      ok: false,
      status: 429,
      error: `Nhập sai quá nhiều lần. Vui lòng thử lại sau ${waitSec} giây.`,
    };
  }

  if (now - record.windowStart > RATE_WINDOW_MS) {
    record.count = 0;
    record.windowStart = now;
  }

  if (!timingSafeMatch(String(password || ''), shareConfig.accessCode)) {
    record.count += 1;
    if (record.count >= MAX_FAILED_ATTEMPTS) {
      record.lockedUntil = now + LOCKOUT_MS;
      record.count = 0;
    }
    loginAttempts.set(ip, record);
    return { ok: false, status: 401, error: 'Mật khẩu truy cập không đúng.' };
  }

  loginAttempts.delete(ip);
  pruneSessions();

  if (sessions.size >= MAX_SESSIONS) {
    const oldestKey = sessions.keys().next().value;
    if (oldestKey) sessions.delete(oldestKey);
  }

  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, {
    createdAt: now,
    lastSeenAt: now,
    expiresAt: now + SESSION_TTL_MS,
    ip,
    userAgent: String(req.headers['user-agent'] || '').slice(0, 120),
  });

  return { ok: true, token };
}

export function getSessionCookieHeader(req, token, clear = false) {
  const isHttps = req.headers['x-forwarded-proto'] === 'https' || req.secure;
  const parts = [
    `${SESSION_COOKIE_NAME}=${clear ? '' : encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    clear ? 'Max-Age=0' : `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

export function logoutRemoteSession(req) {
  const { token } = extractAuthToken(req);
  if (token) sessions.delete(token);
}

export function revokeAllRemoteSessions() {
  sessions.clear();
}

function buildVercelShareLink(tunnelUrl, vercelUrl) {
  if (!tunnelUrl || !vercelUrl) return '';
  return `${vercelUrl}/?api=${encodeURIComponent(tunnelUrl)}`;
}

export function getShareStatus(req) {
  pruneSessions();
  const remote = req ? isRemoteRequest(req) : false;

  const authenticated = !remote || isRemoteAuthenticated(req);
  if (!authenticated) {
    return { isRemote: true, shareEnabled: runtime.enabled, authenticated: false };
  }

  return {
    isRemote: remote,
    authenticated,
    shareEnabled: runtime.enabled,
    status: runtime.status,
    tunnelUrl: runtime.tunnelUrl,
    vercelShareUrl: buildVercelShareLink(runtime.tunnelUrl, shareConfig.vercelUrl),
    targetPort: runtime.targetPort,
    error: runtime.error,
    cloudflaredAvailable: Boolean(runtime.cloudflaredAvailable),
    activeSessionCount: sessions.size,
    settings: {
      accessCode: shareConfig.accessCode,
      vercelUrl: shareConfig.vercelUrl,
      customTunnelUrl: shareConfig.customTunnelUrl,
      autoStart: shareConfig.autoStart,
    },
  };
}

export async function updateShareSettings(updates = {}) {
  const next = { ...shareConfig };
  let shouldRevokeSessions = false;

  if (typeof updates.accessCode === 'string') {
    const trimmed = updates.accessCode.trim();
    if (trimmed.length < 4) {
      throw new Error('Mật khẩu truy cập phải có ít nhất 4 ký tự.');
    }
    if (trimmed !== next.accessCode) {
      next.accessCode = trimmed;
      shouldRevokeSessions = true;
    }
  }

  if (updates.regenerateCode) {
    next.accessCode = generateAccessCode();
    shouldRevokeSessions = true;
  }

  if (typeof updates.vercelUrl === 'string') {
    const raw = updates.vercelUrl.trim();
    if (!raw) {
      next.vercelUrl = '';
    } else {
      const normalized = normalizeUrl(raw);
      if (!normalized) {
        throw new Error('URL Vercel không hợp lệ (ví dụ: https://ten-du-an.vercel.app).');
      }
      next.vercelUrl = normalized;
    }
  }

  if (typeof updates.customTunnelUrl === 'string') {
    const raw = updates.customTunnelUrl.trim();
    if (!raw) {
      next.customTunnelUrl = '';
    } else {
      const normalized = normalizeUrl(raw);
      if (!normalized) {
        throw new Error('URL Tunnel tuỳ chỉnh không hợp lệ (cần bắt đầu bằng https:// hoặc http://).');
      }
      next.customTunnelUrl = normalized;
    }
  }

  if (typeof updates.autoStart === 'boolean') {
    next.autoStart = updates.autoStart;
  }

  shareConfig = next;
  await saveShareConfig();

  if (shouldRevokeSessions) {
    revokeAllRemoteSessions();
  }

  if (runtime.enabled && !runtime.childProcess && shareConfig.customTunnelUrl) {
    runtime.tunnelUrl = shareConfig.customTunnelUrl;
    runtime.tunnelHost = extractHost(shareConfig.customTunnelUrl);
  }

  return getShareStatus();
}

function stopChildProcess() {
  const proc = runtime.childProcess;
  runtime.childProcess = null;
  if (!proc || proc.exitCode !== null || proc.signalCode !== null) return;
  proc.kill('SIGTERM');
  const killTimer = setTimeout(() => {
    if (proc.exitCode === null && proc.signalCode === null) proc.kill('SIGKILL');
  }, 1500);
  killTimer.unref();
  proc.once('exit', () => clearTimeout(killTimer));
}

export function startShare(options = {}) {
  if (startOperation) return startOperation.promise;
  if (runtime.enabled && runtime.status === 'running') return Promise.resolve(getShareStatus());

  const generation = ++shareGeneration;
  const operation = { cancel: null, promise: null };
  startOperation = operation;
  const isCurrent = () => shareGeneration === generation;
  const assertCurrent = () => {
    if (!isCurrent()) throw new Error('Đã hủy khởi tạo chia sẻ.');
  };
  runtime.error = '';
  runtime.status = 'starting';
  runtime.targetPort = Number(PORT) || 3001;

  operation.promise = (async () => {
    // Save the generated access code before opening a public connection.
    await saveShareConfig();
    assertCurrent();
    if (shareConfig.customTunnelUrl && !options.useCloudflared) {
      runtime.enabled = true;
      runtime.status = 'running';
      runtime.tunnelUrl = shareConfig.customTunnelUrl;
      runtime.tunnelHost = extractHost(shareConfig.customTunnelUrl);
      return getShareStatus();
    }

    const hasCloudflared = await detectCloudflared();
    assertCurrent();
    if (!hasCloudflared) {
      throw new Error('Chưa tìm thấy cloudflared trên máy. Hãy cài cloudflared hoặc nhập URL máy chủ chia sẻ thủ công.');
    }

    return new Promise((resolve, reject) => {
      const proc = spawn('cloudflared',
        ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${runtime.targetPort}`],
        { stdio: ['ignore', 'pipe', 'pipe'] });
      runtime.childProcess = proc;
      let settled = false;
      let outputTail = '';
      const startupTimer = setTimeout(() => {
        finishError('Quá thời gian chờ Cloudflare Tunnel cấp đường link.');
      }, 20000);
      startupTimer.unref();

      const finishError = message => {
        if (settled) return;
        settled = true;
        clearTimeout(startupTimer);
        if (isCurrent()) stopChildProcess();
        reject(new Error(message));
      };
      operation.cancel = () => finishError('Đã hủy khởi tạo chia sẻ.');

      const handleChunk = chunk => {
        if (settled || !isCurrent()) return;
        outputTail = (outputTail + chunk.toString('utf8')).slice(-4000);
        // URLs can be split across stdout/stderr chunks.
        const match = outputTail.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com(?=\s|$)/i);
        if (!match) return;
        settled = true;
        clearTimeout(startupTimer);
        runtime.enabled = true;
        runtime.tunnelUrl = match[0];
        runtime.tunnelHost = extractHost(match[0]);
        runtime.status = 'running';
        runtime.error = '';
        resolve(getShareStatus());
      };
      proc.stdout.on('data', handleChunk);
      proc.stderr.on('data', handleChunk);
      proc.once('error', err => finishError(`Không thể khởi chạy cloudflared: ${err.message}`));
      proc.once('exit', (code, signal) => {
        if (!isCurrent() || runtime.childProcess !== proc) return;
        runtime.childProcess = null;
        if (!settled) {
          finishError(`Cloudflare Tunnel dừng bất ngờ (${signal || code || 'unknown'}). ${outputTail.trim()}`.trim());
        } else {
          revokeAllRemoteSessions();
          runtime.enabled = false;
          runtime.status = 'error';
          runtime.error = 'Kết nối chia sẻ đã ngắt. Hãy bật lại chia sẻ và gửi link mới.';
          runtime.tunnelUrl = '';
          runtime.tunnelHost = '';
        }
      });
    });
  })().catch(error => {
    if (isCurrent()) {
      stopChildProcess();
      revokeAllRemoteSessions();
      runtime.enabled = false;
      runtime.status = 'error';
      runtime.error = error.message;
      runtime.tunnelUrl = '';
      runtime.tunnelHost = '';
    }
    throw error;
  }).finally(() => {
    if (startOperation === operation) startOperation = null;
  });
  return operation.promise;
}

export function stopShare() {
  shareGeneration++;
  const operation = startOperation;
  startOperation = null;
  operation?.cancel?.();
  stopChildProcess();
  revokeAllRemoteSessions();
  runtime.enabled = false;
  runtime.status = 'idle';
  runtime.tunnelUrl = '';
  runtime.tunnelHost = '';
  runtime.error = '';
  return getShareStatus();
}

export function shouldAutoStartShare() {
  return process.env.AUTO_SHARE === '1' || shareConfig.autoStart;
}

export function cleanupShareOnExit() {
  const proc = runtime.childProcess;
  stopShare();
  if (!proc || proc.exitCode !== null || proc.signalCode !== null) return Promise.resolve();
  return new Promise(resolve => proc.once('exit', resolve));
}

// Test helper: allows unit tests to simulate an active share session without spawning cloudflared.
export function __setTestShareState(overrides = {}) {
  runtime = { ...runtime, ...overrides };
}
