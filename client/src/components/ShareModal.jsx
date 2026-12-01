import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Link2,
  Loader2,
  Power,
  RefreshCw,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { DialogShell } from './DialogShell.jsx';
import {
  fetchShareStatus,
  revokeRemoteSessions,
  startRemoteShare,
  stopRemoteShare,
  updateShareSettings,
} from '../api.js';

export function ShareModal({
  isOpen,
  shareStatus,
  onStatusChange,
  onClose,
  onNotify,
}) {
  const [accessCode, setAccessCode] = useState('');
  const [vercelUrl, setVercelUrl] = useState('');
  const [customTunnelUrl, setCustomTunnelUrl] = useState('');
  const [autoStart, setAutoStart] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!isOpen) { initializedRef.current = false; return; }
    if (initializedRef.current || !shareStatus?.settings) return;
    initializedRef.current = true;
    setAccessCode(shareStatus.settings.accessCode || '');
    setVercelUrl(shareStatus.settings.vercelUrl || '');
    setCustomTunnelUrl(shareStatus.settings.customTunnelUrl || '');
    setAutoStart(Boolean(shareStatus.settings.autoStart));
    setError('');
  // Initialise the form only when opening; polling must not overwrite edits.
  }, [isOpen, shareStatus]);

  useEffect(() => {
    if (!isOpen) return undefined;
    let cancelled = false;
    const poll = async () => {
      try {
        const status = await fetchShareStatus();
        if (cancelled) return;
        if (status?.isRemote && !status.authenticated) {
          window.dispatchEvent(new CustomEvent('pc:share-auth-required'));
          return;
        }
        onStatusChange?.(status);
      } catch { /* Keep the last status while the connection is unavailable. */ }
    };
    const timer = setInterval(poll, 3000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [isOpen, onStatusChange]);

  if (!isOpen) return null;

  const isRunning = Boolean(shareStatus?.shareEnabled && shareStatus?.status === 'running');
  const isStarting = Boolean(shareStatus?.status === 'starting');
  const acceptStatus = status => {
    if (status?.isRemote && !status.authenticated) {
      window.dispatchEvent(new CustomEvent('pc:share-auth-required'));
      return false;
    }
    onStatusChange?.(status);
    return true;
  };

  const copyText = async (key, text, label) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(prev => (prev === key ? '' : prev)), 2000);
      onNotify?.(`Đã sao chép ${label}`, 'success');
    } catch {
      onNotify?.('Không thể sao chép tự động, hãy chọn và copy thủ công.', 'error');
    }
  };

  const handleToggleShare = async () => {
    setError('');
    setIsBusy(true);
    try {
      if (!isRunning && !(await handleSaveSettings({}, false))) return;
      const nextStatus = isRunning
        ? await stopRemoteShare()
        : await startRemoteShare();
      if (!acceptStatus(nextStatus)) return false;
      onNotify?.(
        nextStatus.shareEnabled ? 'Đã bật chia sẻ từ xa!' : 'Đã tắt chia sẻ từ xa.',
        'success',
      );
    } catch (err) {
      setError(err.message || 'Không thể thay đổi trạng thái chia sẻ.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveSettings = async (extra = {}, notify = true) => {
    setError('');
    setIsSaving(true);
    try {
      const payload = {
        accessCode,
        vercelUrl,
        customTunnelUrl,
        autoStart,
        ...extra,
      };
      const nextStatus = await updateShareSettings(payload);
      if (!acceptStatus(nextStatus)) return false;
      if (nextStatus?.settings) {
        setAccessCode(nextStatus.settings.accessCode || '');
        setVercelUrl(nextStatus.settings.vercelUrl || '');
        setCustomTunnelUrl(nextStatus.settings.customTunnelUrl || '');
        setAutoStart(Boolean(nextStatus.settings.autoStart));
      }
      if (notify) onNotify?.('Đã lưu cài đặt chia sẻ', 'success');
      return true;
    } catch (err) {
      setError(err.message || 'Không thể lưu cài đặt.');
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleRevokeSessions = async () => {
    setError('');
    setIsBusy(true);
    try {
      const nextStatus = await revokeRemoteSessions();
      if (!acceptStatus(nextStatus)) return false;
      onNotify?.('Đã đăng xuất tất cả thiết bị đang xem từ xa.', 'success');
    } catch (err) {
      setError(err.message || 'Không thể thu hồi phiên.');
    } finally {
      setIsBusy(false);
    }
  };

  const primaryShareUrl = shareStatus?.vercelShareUrl || '';
  const inviteText = primaryShareUrl
    ? `Xem & chọn ảnh cưới tại: ${primaryShareUrl}\nMật khẩu truy cập: ${shareStatus?.settings?.accessCode || ''}`
    : '';

  return (
    <DialogShell
      title="Chia sẻ từ xa khi chạy Dev / Local"
      description="Cho phép người khác truy cập và thao tác trực tiếp bộ ảnh trên máy bạn qua đường hầm bảo mật có mật khẩu."
      icon={Globe}
      badge={isRunning ? 'Đang bật' : 'Đang tắt'}
      size="lg"
      onClose={onClose}
      footer={(
        <button type="button" onClick={onClose} className="studio-primary">
          Xong
        </button>
      )}
    >
      <div className="space-y-5">
        {/* Status & Main Toggle */}
        <div className="flex flex-col gap-3 rounded-xl border border-studio-line bg-studio-raised p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-semibold text-stone-100">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  isRunning ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]'
                    : isStarting ? 'animate-pulse bg-amber-400'
                    : 'bg-stone-500'
                }`}
              />
              {isRunning
                ? 'Đang chia sẻ bằng mật khẩu'
                : isStarting
                ? 'Đang khởi tạo Cloudflare Tunnel...'
                : 'Chế độ chia sẻ đang tắt'}
            </div>
            <p className="text-xs text-stone-400">
              {isRunning
                ? `Đang chuyển tiếp cổng nội bộ ${shareStatus?.targetPort || 3001}. Mọi truy cập ngoài localhost đều phải nhập mật khẩu.`
                : 'Khi tắt, máy chủ chặn toàn bộ kết nối từ bên ngoài localhost.'}
            </p>
          </div>

          <button
            type="button"
            onClick={handleToggleShare}
            disabled={isBusy || isStarting}
            className={`inline-flex min-h-9 shrink-0 items-center justify-center gap-2 rounded-lg px-4 text-xs font-semibold transition disabled:opacity-50 ${
              isRunning
                ? 'border border-red-700/60 bg-red-950/60 text-red-200 hover:bg-red-900/70'
                : 'studio-primary'
            }`}
          >
            {isBusy || isStarting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Power className="h-4 w-4" aria-hidden="true" />
            )}
            {isRunning ? 'Tắt chia sẻ' : isBusy || isStarting ? 'Đang kết nối...' : 'Bật chia sẻ ngay'}
          </button>
        </div>

        {/* Active Share Links */}
        {isRunning && (
          <div className="space-y-3 rounded-xl border border-emerald-700/40 bg-emerald-950/20 p-4">
            <p className="text-xs text-stone-300">Giữ máy và ứng dụng đang chạy. Sau khi khởi động lại, đường link mời có thể thay đổi; hãy gửi link mới.</p>
            {!shareStatus?.vercelShareUrl && <p className="text-xs text-amber-200">Lưu URL Vercel để tạo link mời. Địa chỉ API bên dưới không phải link mời.</p>}
            {shareStatus?.tunnelUrl && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-medium text-stone-200">
                  <span className="flex items-center gap-1.5">
                    <Link2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    Địa chỉ kết nối API (Cloudflare Tunnel)
                  </span>
                  <a
                    href={shareStatus.tunnelUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-rose-300 hover:underline"
                  >
                    Mở thử <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareStatus.tunnelUrl}
                    onFocus={e => e.target.select()}
                    className="min-w-0 flex-1 rounded-lg border border-studio-line bg-[var(--studio-panel)] px-3 py-1.5 text-xs text-stone-100"
                  />
                  <button
                    type="button"
                    onClick={() => copyText('tunnel', shareStatus.tunnelUrl, 'địa chỉ API')}
                    className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-studio-line bg-[var(--studio-panel)] px-3 text-xs font-medium text-stone-200 hover:bg-white/5"
                  >
                    {copiedKey === 'tunnel' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    Copy
                  </button>
                </div>
              </div>
            )}

            {shareStatus?.vercelShareUrl && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-medium text-stone-200">
                  <span className="flex items-center gap-1.5">
                    <Globe className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                    Link qua trang Vercel của bạn
                  </span>
                  <a
                    href={shareStatus.vercelShareUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-rose-300 hover:underline"
                  >
                    Mở thử <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareStatus.vercelShareUrl}
                    onFocus={e => e.target.select()}
                    className="min-w-0 flex-1 rounded-lg border border-studio-line bg-[var(--studio-panel)] px-3 py-1.5 text-xs text-stone-100"
                  />
                  <button
                    type="button"
                    onClick={() => copyText('vercel', shareStatus.vercelShareUrl, 'link Vercel')}
                    className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-studio-line bg-[var(--studio-panel)] px-3 text-xs font-medium text-stone-200 hover:bg-white/5"
                  >
                    {copiedKey === 'vercel' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    Copy
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-1.5 text-xs text-stone-300">
                <Users className="h-3.5 w-3.5 text-stone-400" aria-hidden="true" />
                <span>Thiết bị đang đăng nhập: <strong>{shareStatus?.activeSessionCount || 0}</strong></span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {inviteText && (
                  <button
                    type="button"
                    onClick={() => copyText('invite', inviteText, 'link và mật khẩu')}
                    className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-studio-line bg-[var(--studio-panel)] px-3 text-xs font-medium text-stone-100 hover:bg-white/5"
                  >
                    {copiedKey === 'invite' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    Sao chép Link + Mật khẩu
                  </button>
                )}
                {(shareStatus?.activeSessionCount || 0) > 0 && (
                  <button
                    type="button"
                    onClick={handleRevokeSessions}
                    disabled={isBusy}
                    className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-amber-700/50 bg-amber-950/40 px-3 text-xs font-medium text-amber-200 hover:bg-amber-900/50"
                  >
                    Đăng xuất tất cả khách
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Access Code & Vercel Settings */}
        <div className="space-y-4 rounded-xl border border-studio-line bg-studio-raised p-4">
          <div className="space-y-1.5">
            <label htmlFor="share-access-code" className="flex items-center gap-1.5 text-xs font-semibold text-stone-200">
              <KeyRound className="h-3.5 w-3.5 text-rose-300" aria-hidden="true" />
              Mật khẩu truy cập (bắt buộc cho người xem từ xa)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[180px] flex-1">
                <input
                  id="share-access-code"
                  type={showCode ? 'text' : 'password'}
                  value={accessCode}
                  onChange={e => setAccessCode(e.target.value)}
                  placeholder="Tối thiểu 4 ký tự"
                  className="w-full rounded-lg border border-studio-line bg-[var(--studio-panel)] py-1.5 pl-3 pr-9 text-sm font-mono text-stone-100 focus:border-[var(--studio-accent)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowCode(v => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-stone-400 hover:text-stone-200"
                  aria-label={showCode ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                >
                  {showCode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  const bytes = new Uint8Array(8);
                  crypto.getRandomValues(bytes);
                  setAccessCode(Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join(''));
                  setShowCode(true);
                }}
                disabled={isSaving}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-studio-line bg-[var(--studio-panel)] px-3 text-xs font-medium text-stone-200 hover:bg-white/5"
                title="Tạo mật khẩu mới; lưu để áp dụng"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Tạo mã mới
              </button>
            </div>
            <p className="text-[11px] text-stone-400">
              Đổi mật khẩu sẽ tự động đăng xuất toàn bộ khách đang truy cập. Hãy ghi nhớ mật khẩu mới trước khi lưu; mật khẩu tạo ngẫu nhiên cần được lưu để áp dụng.
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="share-vercel-url" className="text-xs font-semibold text-stone-200">
              URL Vercel đã deploy (tuỳ chọn)
            </label>
            <input
              id="share-vercel-url"
              type="url"
              value={vercelUrl}
              onChange={e => setVercelUrl(e.target.value)}
              placeholder="https://ten-du-an-cua-ban.vercel.app"
              className="w-full rounded-lg border border-studio-line bg-[var(--studio-panel)] px-3 py-1.5 text-xs text-stone-100 placeholder:text-stone-500 focus:border-[var(--studio-accent)] focus:outline-none"
            />
            <p className="text-[11px] text-stone-400">
              Nếu bạn đã deploy giao diện lên Vercel, nhập URL Vercel vào đây để tạo link chia sẻ qua Vercel kết nối về máy dev của bạn.
            </p>
          </div>

          {!shareStatus?.cloudflaredAvailable && (
            <div className="space-y-1.5">
              <label htmlFor="share-custom-tunnel" className="text-xs font-semibold text-stone-200">
                URL Tunnel thủ công (ngrok / cloudflared tự chạy)
              </label>
              <input
                id="share-custom-tunnel"
                type="url"
                value={customTunnelUrl}
                onChange={e => setCustomTunnelUrl(e.target.value)}
                placeholder="https://xxxx.ngrok-free.app"
                className="w-full rounded-lg border border-studio-line bg-[var(--studio-panel)] px-3 py-1.5 text-xs text-stone-100 placeholder:text-stone-500 focus:border-[var(--studio-accent)] focus:outline-none"
              />
            </div>
          )}

          <label className="flex cursor-pointer items-center gap-2.5 text-xs text-stone-200">
            <input
              type="checkbox"
              checked={autoStart}
              onChange={e => setAutoStart(e.target.checked)}
              className="h-4 w-4 rounded border-studio-line accent-[var(--studio-accent)]"
            />
            <span>Tự động bật chia sẻ mỗi khi khởi động <code className="rounded bg-white/5 px-1">npm run dev</code> hoặc <code className="rounded bg-white/5 px-1">npm start</code></span>
          </label>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => handleSaveSettings()}
              disabled={isSaving}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-studio-line bg-[var(--studio-panel)] px-3.5 text-xs font-semibold text-stone-100 hover:bg-white/5 disabled:opacity-50"
            >
              {isSaving ? 'Đang lưu...' : 'Lưu cài đặt'}
            </button>
          </div>
        </div>

        {error && (
          <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-700/50 bg-red-950/60 px-3 py-2.5 text-xs text-red-200">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
      </div>
    </DialogShell>
  );
}
