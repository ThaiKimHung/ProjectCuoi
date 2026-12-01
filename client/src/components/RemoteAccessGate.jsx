import React, { useState } from 'react';
import { Aperture, ArrowRight, Eye, EyeOff, Globe, Lock, Server } from 'lucide-react';
import {
  clearApiBaseUrl,
  getApiBaseUrl,
  loginRemoteShare,
  setApiBaseUrl,
} from '../api.js';

export function RemoteAccessGate({
  mode = 'auth', // 'auth' | 'connect'
  initialError = '',
  onAuthenticated,
  onRetry,
}) {
  const [serverUrl, setServerUrl] = useState(() => getApiBaseUrl());
  const [editingServer, setEditingServer] = useState(mode === 'connect');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(initialError);

  const handleSubmit = async event => {
    event.preventDefault();
    setError('');

    const needsServerInput = mode === 'connect' || editingServer;
    if (needsServerInput) {
      const trimmedServer = serverUrl.trim();
      if (!trimmedServer) {
        setError('Vui lòng nhập đường link Tunnel từ máy đang chạy dev/server.');
        return;
      }
      try {
        setApiBaseUrl(trimmedServer);
      } catch (err) {
        setError(err.message);
        return;
      }
    }

    if (!password.trim()) {
      setError('Vui lòng nhập mật khẩu truy cập.');
      return;
    }

    setIsSubmitting(true);
    try {
      await loginRemoteShare(password.trim());
      setPassword('');
      onAuthenticated?.();
    } catch (err) {
      if (err.message?.includes('Failed to fetch') || err.name === 'TypeError') {
        setError('Không kết nối được tới máy chủ ảnh. Hãy kiểm tra máy chủ đang chạy và đường link Tunnel còn hoạt động.');
      } else {
        setError(err.message || 'Không thể đăng nhập.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetServer = () => {
    clearApiBaseUrl();
    setServerUrl('');
    setEditingServer(true);
    setError('');
  };

  const currentBase = getApiBaseUrl();

  return (
    <div className="studio flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-studio-line bg-[var(--studio-panel)] shadow-2xl">
        <div className="border-b border-studio-line px-6 py-5">
          <div className="flex items-center gap-3">
            <span className="studio-logo">
              <Aperture className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-base font-semibold text-stone-100">Wedding Curator</h1>
              <p className="text-xs text-stone-400">
                {mode === 'connect'
                  ? 'Kết nối tới bộ ảnh trên máy chủ đang chia sẻ'
                  : 'Phiên chia sẻ từ xa được bảo vệ bằng mật khẩu'}
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {(mode === 'connect' || editingServer) ? (
            <div className="space-y-1.5">
              <label htmlFor="remote-server-url" className="flex items-center gap-1.5 text-xs font-medium text-stone-200">
                <Server className="h-3.5 w-3.5 text-rose-300" aria-hidden="true" />
                Link máy chủ chia sẻ (Cloudflare Tunnel)
              </label>
              <input
                id="remote-server-url"
                type="url"
                value={serverUrl}
                onChange={e => setServerUrl(e.target.value)}
                placeholder="https://ten-ngau-nhien.trycloudflare.com"
                autoFocus={mode === 'connect'}
                className="w-full rounded-lg border border-studio-line bg-studio-raised px-3 py-2 text-sm text-stone-100 placeholder:text-stone-500 focus:border-[var(--studio-accent)] focus:outline-none"
              />
              <p className="text-[11px] text-stone-400">
                Chủ máy tính chạy <code className="rounded bg-white/5 px-1 py-0.5">npm run dev</code> và bật nút <strong>Chia sẻ</strong> để lấy link này.
              </p>
            </div>
          ) : currentBase ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-studio-line bg-studio-raised px-3 py-2 text-xs">
              <div className="flex min-w-0 items-center gap-2 text-stone-300">
                <Globe className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                <span className="truncate">{currentBase}</span>
              </div>
              <button
                type="button"
                onClick={handleResetServer}
                className="shrink-0 font-medium text-rose-300 hover:underline"
              >
                Đổi link
              </button>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label htmlFor="remote-access-password" className="flex items-center gap-1.5 text-xs font-medium text-stone-200">
              <Lock className="h-3.5 w-3.5 text-rose-300" aria-hidden="true" />
              Mật khẩu truy cập
            </label>
            <div className="relative">
              <input
                id="remote-access-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu do chủ máy cung cấp"
                autoFocus={mode !== 'connect'}
                autoComplete="current-password"
                className="w-full rounded-lg border border-studio-line bg-studio-raised py-2 pl-3 pr-10 text-sm text-stone-100 placeholder:text-stone-500 focus:border-[var(--studio-accent)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword(v => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-stone-400 hover:text-stone-200"
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div role="alert" className="rounded-lg border border-red-700/50 bg-red-950/60 px-3 py-2 text-xs text-red-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="studio-primary w-full py-2.5 text-sm"
          >
            {isSubmitting ? 'Đang xác thực...' : (
              <>
                Vào xem &amp; thao tác ảnh
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </>
            )}
          </button>
          <button type="button" onClick={onRetry} disabled={isSubmitting}
            className="w-full rounded-lg border border-studio-line px-3 py-2 text-xs font-medium text-stone-200 hover:bg-white/5">
            Thử kết nối lại
          </button>
        </form>
      </div>
    </div>
  );
}
