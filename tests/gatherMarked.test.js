import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planGatherMarked } from '../client/src/gatherMarked.js';

const photo = (relPath, triage = null, isFavorite = false) => ({ relPath, triage, isFavorite });

const photos = [
  photo('Le/a.jpg', 'pick'),
  photo('Le/b.jpg', 'maybe'),
  photo('Le/c.jpg', 'reject'),
  photo('Le/d.jpg', 'pick', true),
  photo('Le/e.jpg'),
  photo('Le/f.jpg', null, true),
];

const byId = plan => Object.fromEntries(plan.groups.map(group => [group.id, group]));

test('groups every mark into its own folder at the root', () => {
  const plan = planGatherMarked(photos, {}, '');
  const groups = byId(plan);
  assert.deepEqual(groups.favorite.files, ['Le/d.jpg', 'Le/f.jpg']);
  assert.deepEqual(groups.pick.files, ['Le/a.jpg']);
  assert.deepEqual(groups.maybe.files, ['Le/b.jpg']);
  assert.deepEqual(groups.reject.files, ['Le/c.jpg']);
  assert.equal(plan.total, 5);
  assert.deepEqual(plan.moves.map(move => move.targetFolder), ['Yeu_Thich', 'Giu_Lai', 'Can_Nhac', 'Bo_Qua']);
});

test('a disabled favorite group lets favorites fall through to their triage', () => {
  const plan = planGatherMarked(photos, { favorite: { enabled: false } }, '');
  const groups = byId(plan);
  assert.deepEqual(groups.favorite.files, []);
  assert.deepEqual(groups.pick.files, ['Le/a.jpg', 'Le/d.jpg']);
  assert.equal(plan.total, 4);
});

test('folders are created inside the current folder and custom names are sanitized', () => {
  const plan = planGatherMarked(photos, { pick: { enabled: true, folder: ' Chọn/Đẹp ' } }, 'Le');
  assert.equal(byId(plan).pick.targetFolder, 'Le/Chọn-Đẹp');
});

test('photos already in their target folder are counted but not moved', () => {
  const plan = planGatherMarked([photo('Giu_Lai/a.jpg', 'pick'), photo('giu_lai/b.jpg', 'pick'), photo('x/c.jpg', 'pick')], {}, '');
  const pick = byId(plan).pick;
  assert.deepEqual(pick.files, ['x/c.jpg']);
  assert.equal(pick.alreadyThere, 2);
});

test('an enabled group with an empty folder name is an error and is not moved', () => {
  const plan = planGatherMarked(photos, { reject: { enabled: true, folder: '  ' } }, '');
  assert.equal(plan.hasErrors, true);
  assert.ok(byId(plan).reject.error);
  assert.ok(!plan.moves.some(move => move.files.includes('Le/c.jpg')));
});
