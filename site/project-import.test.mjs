import assert from 'node:assert/strict';
import test from 'node:test';
import { archiveProject } from './archive.mjs';
import { inspectArchive, inspectFolder } from './project-import.mjs';
import { applyUpgrade, compareUpgrade, describeBaseline, readProjectManifest, reviewProject, sha256, stampProject } from './project-version.mjs';
import { catalogBaseline, changePreview, createCheckpoint, restoreCheckpoint } from './resume-review.mjs';
import fingerprints from './baselines/catalog-b87175f.json' with { type: 'json' };

const project = (version, files) => new Map([['project.json', JSON.stringify({ schemaVersion: 1,
  configuration: 'tracker-local', template: `tracker@${version}` })], ...files]);
const roundTrip = (files) => inspectArchive(archiveProject(files));

test('inspects valid text and binary files and rejects unsafe ZIPs', () => {
  const binary = new Uint8Array([0, 255, 128, 10]);
  assert.deepEqual(roundTrip(new Map([['asset.bin', binary]])).get('asset.bin'), binary);
  for (const paths of [['../file'], ['/root'], ['.env'], ['node_modules/source'], ['README', 'readme'], ['dir', 'dir/file']]) {
    assert.throws(() => roundTrip(new Map(paths.map((path) => [path, 'data']))));
  }
  assert.throws(() => inspectArchive(new Uint8Array([1, 2, 3])));
  assert.throws(() => roundTrip(new Map([['huge.txt', 'a'.repeat(4 * 1024 * 1024 + 1)]])), /size limit/);
  const zip = archiveProject(new Map([['file', 'contents']]));
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const central = view.getUint32(zip.length - 6, true);
  view.setUint32(central + 38, 0xa0000000, true);
  assert.throws(() => inspectArchive(zip), /link/);
  view.setUint32(central + 38, 0, true);
  zip[34] ^= 1;
  assert.throws(() => inspectArchive(zip));
});

test('folder import skips private and generated directories before opening files', async () => {
  const file = (path, data = 'local') => ({ webkitRelativePath: `demo/${path}`, size: data.length,
    arrayBuffer: async () => new TextEncoder().encode(data).buffer });
  const excluded = ['.env', 'node_modules/index.js', '.git/config', 'private.sqlite-wal', 'secrets.txt', 'dist/bundle.js'];
  const imported = await inspectFolder([file('README.md'), ...excluded.map((path) => ({ ...file(path),
    arrayBuffer: async () => assert.fail('Excluded file was read') }))]);
  assert.deepEqual([...imported.files.keys()], ['README.md']);
  assert.deepEqual(imported.skipped, excluded);
  for (const paths of [['../bad'], ['Foo.ts','foo.ts'], ['folder','folder/file'], ['bad:filename']]) {
    await assert.rejects(inspectFolder(paths.map((path) => file(path))));
  }
  await assert.rejects(inspectFolder([{ ...file('huge.txt'), size: 4 * 1024 * 1024 + 1 }]), /limits/);
});

test('32 trusted fingerprints can identify an old export independently of its supplied file list', async () => {
  assert.equal(fingerprints.entries.length, 32);
  assert.equal(new Set(fingerprints.entries.map(({ project }) => project.configuration)).size, 32);
  for (const { project, baselineId, hashes } of fingerprints.entries) {
    assert.equal(await sha256(JSON.stringify([project.configuration, project.template, hashes])), baselineId);
  }
  const entry = fingerprints.entries[0];
  const files = new Map([['project.json', JSON.stringify({ schemaVersion: 2, ...entry.project, baselineId: entry.baselineId, files: {} })],
    ['local-notes.md', 'local edit']]);
  const baseline = await catalogBaseline(readProjectManifest(files));
  const verified = await reviewProject(files, [baseline]);
  assert.equal(verified.baseline.baselineId, entry.baselineId);
  assert.ok(!verified.baseline.files);
  assert.ok(verified.changes.some(({ path, status }) => path === 'local-notes.md' && status === 'added'));
  assert.ok(verified.changes.some(({ status }) => status === 'removed'));
  assert.equal(await catalogBaseline({ schemaVersion: 2, baselineId: 'f'.repeat(64) }), null);
});

test('change previews and checkpoints keep only explicit context and expire changed file choices', async () => {
  const before = project('0.1.0', [['a.ts', 'first\nold\nkeep\nlast'], ['b.ts', 'Sample source']]);
  const baseline = await describeBaseline(before);
  const files = await stampProject(before);
  files.set('a.ts', 'first\nnew\nkeep\nlast');
  const opened = { ...await reviewProject(files, [baseline]), files, checklist: { setup: [{ text: 'Install', completed: true }] } };
  const preview = changePreview(before.get('a.ts'), files.get('a.ts'));
  assert.match(preview, /- old\n\+ new/);
  assert.equal(changePreview(new Uint8Array([255]), 'valid'), null);
  assert.equal(changePreview('a\n'.repeat(400), 'different'), null);
  const draft = { task: 'Add a filter', checks: ['Filtered rows are visible'], area: 'task-crud', budget: 2000 };
  const selected = [{ path: 'a.ts', mode: 'diff' }, { path: 'b.ts', mode: 'excerpt' }];
  const checkpoint = JSON.stringify(await createCheckpoint(opened, draft, selected));
  assert.doesNotMatch(checkpoint, /Sample source|first/);
  assert.deepEqual((await restoreCheckpoint(opened, checkpoint)).selected, selected);
  files.set('a.ts', 'newer edit');
  files.delete('b.ts');
  const restored = await restoreCheckpoint(opened, checkpoint);
  assert.deepEqual(restored.selected, []);
  assert.deepEqual(restored.stale.map(({ reason }) => reason), ['File changed','Missing or ineligible']);
  assert.equal(restored.draft.setup[0].completed, true);
  await assert.rejects(restoreCheckpoint({ ...opened, project: { configuration: 'other-local' } }, checkpoint), /different configuration/);
});

test('verifies legacy and versioned baselines and detects edits without trusting supplied hashes', async () => {
  const files = project('0.1.0', [['old.txt', 'old'], ['edit.txt', 'before'], ['same.txt', 'same']]);
  const baseline = await describeBaseline(files);
  const legacy = await reviewProject(roundTrip(files), [baseline]);
  assert.equal(legacy.baseline.baselineId, baseline.baselineId);
  const stamped = await stampProject(files);
  stamped.delete('old.txt');
  stamped.set('edit.txt', 'after');
  stamped.set('new.txt', 'new');
  const report = await reviewProject(roundTrip(stamped), [baseline]);
  assert.deepEqual(report.changes, [{ path: 'edit.txt', status: 'modified' }, { path: 'new.txt', status: 'added' }, { path: 'old.txt', status: 'removed' }]);
  assert.equal((await reviewProject(roundTrip(stamped), [])).baseline, null);
  stamped.set('project.json', JSON.stringify({ ...readProjectManifest(stamped), files: { '../escape': 'a'.repeat(64) } }));
  assert.throws(() => readProjectManifest(stamped), /Invalid baseline/);
});

test('three-way upgrade preserves user additions and requires explicit choices for overlaps', async () => {
  const original = project('0.1.0', [['edit.txt', 'base'], ['remove.txt', 'base'], ['keep.txt', 'base']]);
  const baseline = await describeBaseline(original);
  const local = await stampProject(original);
  local.set('edit.txt', 'user edit');
  local.set('custom.bin', new Uint8Array([255, 7]));
  const imported = roundTrip(local);
  const reviewed = await reviewProject(imported, [baseline]);
  const target = await describeBaseline(project('0.2.0', [['edit.txt', 'starter edit'], ['keep.txt', 'base'], ['add.txt', 'new starter file']]));
  const changes = compareUpgrade(reviewed, target);
  assert.deepEqual(changes, [{ path: 'add.txt', status: 'apply' }, { path: 'edit.txt', status: 'conflict' }, { path: 'remove.txt', status: 'apply' }]);
  await assert.rejects(applyUpgrade(imported, target, changes, new Map()), /Choose how/);
  const upgraded = roundTrip(await applyUpgrade(imported, target, changes, new Map([['edit.txt', 'local']])));
  assert.equal(new TextDecoder().decode(upgraded.get('edit.txt')), 'user edit');
  assert.equal(new TextDecoder().decode(upgraded.get('add.txt')), 'new starter file');
  assert.deepEqual(upgraded.get('custom.bin'), local.get('custom.bin'));
  assert.equal(upgraded.has('remove.txt'), false);
  assert.equal(readProjectManifest(upgraded).baselineId, target.baselineId);
});

test('a new starter path cannot silently replace an overlapping local path', async () => {
  const original = project('0.1.0', [['existing.txt', 'base']]);
  const local = await stampProject(original);
  local.set('examples', 'my local examples');
  const reviewed = await reviewProject(local, [await describeBaseline(original)]);
  const target = await describeBaseline(project('0.2.0', [['existing.txt', 'base'], ['examples/demo.md', 'starter example']]));
  const changes = compareUpgrade(reviewed, target);
  assert.deepEqual(changes, [{ path: 'examples/demo.md', status: 'conflict', blockedBy: ['examples'] }]);
  const kept = await applyUpgrade(local, target, changes, new Map([['examples/demo.md', 'local']]));
  assert.equal(kept.get('examples'), 'my local examples');
  const replaced = await applyUpgrade(local, target, changes, new Map([['examples/demo.md', 'upstream']]));
  assert.equal(replaced.has('examples'), false);
  assert.equal(replaced.get('examples/demo.md'), 'starter example');
});
