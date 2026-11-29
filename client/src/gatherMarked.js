import { sanitizeFolderName } from './photoRange.js';

// Mark groups in priority order: a photo that matches several (e.g. favorite
// and "Giữ lại") goes to the first enabled group it matches.
export const MARK_GROUPS = [
  { id: 'favorite', label: 'Yêu thích', defaultFolder: 'Yeu_Thich', matches: photo => Boolean(photo.isFavorite) },
  { id: 'pick', label: 'Giữ lại', defaultFolder: 'Giu_Lai', matches: photo => photo.triage === 'pick' },
  { id: 'maybe', label: 'Cân nhắc', defaultFolder: 'Can_Nhac', matches: photo => photo.triage === 'maybe' },
  { id: 'reject', label: 'Bỏ qua', defaultFolder: 'Bo_Qua', matches: photo => photo.triage === 'reject' },
];

const parentOf = relPath => {
  const index = relPath.lastIndexOf('/');
  return index < 0 ? '' : relPath.slice(0, index);
};

const sameFolder = (a, b) => a.normalize('NFC').toLowerCase() === b.normalize('NFC').toLowerCase();

// Plan moving every marked photo into one folder per mark, inside baseFolder.
// settings: { [groupId]: { enabled: boolean, folder: string } }
export function planGatherMarked(photos, settings, baseFolder = '') {
  const groups = MARK_GROUPS.map(group => {
    const setting = settings?.[group.id] ?? {};
    const enabled = setting.enabled !== false;
    const folderName = sanitizeFolderName(setting.folder ?? group.defaultFolder);
    return {
      id: group.id,
      label: group.label,
      enabled,
      folderName,
      targetFolder: folderName ? (baseFolder ? `${baseFolder}/${folderName}` : folderName) : '',
      files: [],
      alreadyThere: 0,
      error: enabled && !folderName ? 'Nhập tên thư mục hợp lệ.' : null,
    };
  });

  for (const photo of photos) {
    const index = MARK_GROUPS.findIndex((group, i) => groups[i].enabled && group.matches(photo));
    if (index < 0) continue;
    const group = groups[index];
    if (!group.targetFolder) continue;
    if (sameFolder(parentOf(photo.relPath), group.targetFolder)) group.alreadyThere++;
    else group.files.push(photo.relPath);
  }

  const moves = groups
    .filter(group => group.enabled && group.files.length > 0 && !group.error)
    .map(group => ({ files: group.files, targetFolder: group.targetFolder, label: group.folderName }));

  return {
    groups,
    moves,
    total: moves.reduce((sum, move) => sum + move.files.length, 0),
    hasErrors: groups.some(group => group.error),
  };
}
