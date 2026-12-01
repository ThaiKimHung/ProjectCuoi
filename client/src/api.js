const STORAGE_API_BASE_KEY = 'pc_remote_api_base';
const STORAGE_SHARE_TOKEN_KEY = 'pc_share_token';

function normalizeApiBase(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.origin;
  } catch {
    return '';
  }
}

function getStorage(key) {
  try {
    if (typeof sessionStorage === 'undefined') return '';
    return sessionStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

function setStorage(key, value) {
  try {
    if (typeof sessionStorage === 'undefined') return;
    if (value) {
      sessionStorage.setItem(key, value);
    } else {
      sessionStorage.removeItem(key);
    }
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

// Read ?api=<tunnel-url> or ?server=<tunnel-url> on initial load (used for Vercel -> local tunnel)
if (typeof window !== 'undefined' && window.location?.search) {
  try {
    const params = new URLSearchParams(window.location.search);
    const paramUrl = params.get('api') || params.get('server');
    if (paramUrl) {
      const normalized = normalizeApiBase(paramUrl);
      if (normalized) {
        const previous = getStorage(STORAGE_API_BASE_KEY);
        if (previous !== normalized) {
          setStorage(STORAGE_SHARE_TOKEN_KEY, '');
        }
        setStorage(STORAGE_API_BASE_KEY, normalized);
      }
      params.delete('api');
      params.delete('server');
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash || ''}`;
      window.history.replaceState({}, '', nextUrl);
    }
  } catch {
    // ignore invalid URL params
  }
}

export function getApiBaseUrl() {
  const stored = getStorage(STORAGE_API_BASE_KEY);
  if (stored) return stored;
  const envUrl = typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL;
  return normalizeApiBase(envUrl || '');
}

export function setApiBaseUrl(rawUrl) {
  const normalized = normalizeApiBase(rawUrl);
  if (rawUrl && !normalized) {
    throw new Error('URL máy chủ không hợp lệ (cần bắt đầu bằng https:// hoặc http://).');
  }
  const previous = getApiBaseUrl();
  if (previous !== normalized) {
    setStorage(STORAGE_SHARE_TOKEN_KEY, '');
  }
  setStorage(STORAGE_API_BASE_KEY, normalized);
  return normalized;
}

export function clearApiBaseUrl() {
  setStorage(STORAGE_API_BASE_KEY, '');
  setStorage(STORAGE_SHARE_TOKEN_KEY, '');
}

export function getShareToken() {
  return getStorage(STORAGE_SHARE_TOKEN_KEY);
}

export function setShareToken(token) {
  setStorage(STORAGE_SHARE_TOKEN_KEY, typeof token === 'string' ? token.trim() : '');
}

export function clearShareToken() {
  setStorage(STORAGE_SHARE_TOKEN_KEY, '');
}

async function apiClient(endpoint, options = {}) {
  const { skipAuthEvent = false, ...fetchOptions } = options;
  const base = getApiBaseUrl();
  const url = `${base}/api${endpoint}`;
  const token = getShareToken();

  const headers = {
    'Content-Type': 'application/json',
    ...(fetchOptions.headers || {}),
  };
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  const config = {
    credentials: 'include',
    ...fetchOptions,
    headers,
  };

  const res = await fetch(url, config);
  const contentType = res.headers.get('content-type') || '';
  let data;

  if (contentType.includes('application/json')) {
    data = await res.json();
  } else {
    data = await res.text();
  }

  if (!res.ok) {
    if (res.status === 401 && data && typeof data === 'object' && data.code === 'SHARE_AUTH_REQUIRED'
      && token === getShareToken() && base === getApiBaseUrl()) {
      clearShareToken();
      if (!skipAuthEvent && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('pc:share-auth-required'));
      }
    }
    const errorMsg = (data && typeof data === 'object' && data.error) 
      || (typeof data === 'string' && data) 
      || `Lỗi máy chủ: HTTP ${res.status}`;
    const error = new Error(errorMsg);
    error.status = res.status;
    error.code = data && typeof data === 'object' ? data.code : undefined;
    throw error;
  }

  if (!contentType.includes('application/json')) {
    throw new Error('Máy chủ API trả về dữ liệu không hợp lệ. Hãy kiểm tra địa chỉ kết nối.');
  }
  return data;
}

// URL of a photo image: kind is 'thumbnail', 'preview' or 'original'. The server lets the
// browser cache these, so the file's mtime is part of the URL: an edited photo saved under
// the same name gets a new URL instead of the old cached image.
export function photoImageUrl(kind, photo) {
  const params = new URLSearchParams({ path: photo.relPath });
  if (photo.mtime) params.set('v', String(Math.round(photo.mtime)));
  const token = getShareToken();
  if (token) params.set('st', token);
  return `${getApiBaseUrl()}/api/${kind}?${params}`;
}

export function fetchShareStatus() {
  return apiClient('/share/status', { cache: 'no-store', skipAuthEvent: true });
}

export async function loginRemoteShare(password) {
  const result = await apiClient('/share/login', {
    method: 'POST',
    body: JSON.stringify({ password }),
    skipAuthEvent: true,
  });
  if (result?.token) {
    setShareToken(result.token);
  }
  return result;
}

export async function logoutRemoteShare() {
  const token = getShareToken();
  const base = getApiBaseUrl();
  try {
    await apiClient('/share/logout', { method: 'POST', skipAuthEvent: true });
  } finally {
    if (token === getShareToken() && base === getApiBaseUrl()) clearShareToken();
  }
}

export function startRemoteShare(options = {}) {
  return apiClient('/share/start', {
    method: 'POST',
    body: JSON.stringify(options),
  });
}

export function stopRemoteShare() {
  return apiClient('/share/stop', { method: 'POST' });
}

export function updateShareSettings(settings) {
  return apiClient('/share/settings', {
    method: 'POST',
    body: JSON.stringify(settings),
  });
}

export function revokeRemoteSessions() {
  return apiClient('/share/sessions/revoke', { method: 'POST' });
}

export function fetchConfig() {
  return apiClient('/config');
}

export function updateConfig(photosDir) {
  return apiClient('/config', {
    method: 'POST',
    body: JSON.stringify({ photosDir }),
  });
}

export function fetchTree() {
  return apiClient('/tree');
}

export async function fetchPhotos(folder = '', filter = 'all', sort = 'name-asc') {
  const params = new URLSearchParams({ folder, filter, sort, compactBursts: '1' });
  const { burstGroups, ...result } = await apiClient(`/photos?${params.toString()}`);
  if (burstGroups) {
    result.photos = result.photos.map(photo => (
      burstGroups[photo.burstId] ? { ...photo, burstPhotos: burstGroups[photo.burstId] } : photo
    ));
  }
  return result;
}

export function fetchDuplicatePhotos(signal) {
  return apiClient('/photos/duplicates', { signal, cache: 'no-store' });
}

export function createFolder(parentRelPath, name) {
  return apiClient('/folders/create', {
    method: 'POST',
    body: JSON.stringify({ parentRelPath, name }),
  });
}

export function renameFolder(folderRelPath, newName) {
  return apiClient('/folders/rename', {
    method: 'POST',
    body: JSON.stringify({ folderRelPath, newName }),
  });
}

export function deleteFolder(folderRelPath) {
  return apiClient('/folders/delete', {
    method: 'POST',
    body: JSON.stringify({ folderRelPath }),
  });
}

export function movePhotos(files, targetFolder) {
  return apiClient('/photos/move', {
    method: 'POST',
    body: JSON.stringify({ files, targetFolder }),
  });
}

export function movePhotoGroups(groups) {
  return apiClient('/photos/move', {
    method: 'POST',
    body: JSON.stringify({ groups: groups.map(({ files, targetFolder }) => ({ files, targetFolder })) }),
  });
}

export function undoPhotoMove(undoToken) {
  return apiClient('/photos/move/undo', {
    method: 'POST',
    body: JSON.stringify({ undoToken }),
  });
}

export function markPhotosViewed(files, viewed = true) {
  return apiClient('/photos/viewed', {
    method: 'POST',
    body: JSON.stringify({ files, viewed }),
  });
}

export function resetViewedPhotos(collectionId) {
  return apiClient('/photos/viewed/reset', {
    method: 'POST',
    body: JSON.stringify({ collectionId }),
  });
}

export function toggleFavorite(file, favorite) {
  return apiClient('/photos/favorite', {
    method: 'POST',
    body: JSON.stringify({ file, favorite }),
  });
}

export function saveNote(file, note) {
  return apiClient('/photos/note', {
    method: 'POST',
    body: JSON.stringify({ file, note }),
  });
}

export function fetchViewedState() {
  return apiClient('/data/viewed-state');
}

export function generateSamplePhotos() {
  return apiClient('/generate-samples', { method: 'POST' });
}

export function browseFilesystem(dir = '') {
  const params = dir ? `?dir=${encodeURIComponent(dir)}` : '';
  return apiClient(`/browse-filesystem${params}`);
}

export function pickFolderNative() {
  return apiClient('/pick-folder-native', { method: 'POST' });
}

export function copyPhotosToExport(files, targetFolderName = 'Gui_Studio_In') {
  return apiClient('/photos/copy-export', {
    method: 'POST',
    body: JSON.stringify({ files, targetFolderName }),
  });
}

export function savePhotoAnnotations(file, annotations) {
  return apiClient('/photos/annotations', {
    method: 'POST',
    body: JSON.stringify({ file, annotations }),
  });
}

export function setPhotosTriage(files, status) {
  const fileList = Array.isArray(files) ? files : [files];
  return apiClient('/photos/triage', {
    method: 'POST',
    body: JSON.stringify({ files: fileList, status }),
  });
}

export function togglePhotoInAlbum(albumId, file, inAlbum = true) {
  return apiClient('/albums/toggle', {
    method: 'POST',
    body: JSON.stringify({ albumId, file, inAlbum }),
  });
}

export function setAlbumMembership(albumId, files, inAlbum) {
  return apiClient('/albums/membership', {
    method: 'POST',
    body: JSON.stringify({ albumId, files, inAlbum }),
  });
}

export function createVirtualAlbum(id, name, quota = 0) {
  return apiClient('/albums/create', {
    method: 'POST',
    body: JSON.stringify({ id, name, quota }),
  });
}

export function deleteVirtualAlbum(id) {
  return apiClient('/albums/delete', {
    method: 'POST',
    body: JSON.stringify({ id }),
  });
}

export function updateAlbumQuota(albumId, quota) {
  return apiClient('/albums/quota', {
    method: 'POST',
    body: JSON.stringify({ albumId, quota }),
  });
}

export function exportCategorizedPackage(targetFolderName, categories) {
  return apiClient('/photos/export-package', {
    method: 'POST',
    body: JSON.stringify({ targetFolderName, categories }),
  });
}

export function saveUserSession(session, photosDir) {
  return apiClient('/session', {
    method: 'POST',
    body: JSON.stringify({ session, photosDir }),
    keepalive: true,
  });
}

export function downloadCollectionBackup(collectionId) {
  const query = new URLSearchParams({ collectionId });
  return apiClient(`/collection-backup?${query}`);
}

export function previewCollectionBackup(backup, collectionId) {
  return apiClient('/collection-backup/preview', {
    method: 'POST',
    body: JSON.stringify({ backup, collectionId }),
  });
}

export function restoreCollectionBackup(backup, collectionId, previewToken) {
  return apiClient('/collection-backup/restore', {
    method: 'POST',
    body: JSON.stringify({ backup, collectionId, previewToken }),
  });
}
