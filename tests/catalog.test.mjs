import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { catalogManifest } from '../catalog/schema.mjs';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));

test('catalog declares fourteen distinct configurations with valid pinned modules', () => {
  const { templates, modules } = catalogManifest.parse(read('../catalog/catalog.json'));
  const byRef = new Map(modules.map((module) => [`${module.id}@${module.version}`, module]));
  assert.equal(byRef.size, modules.length);
  const configurations = new Set();

  for (const template of templates) {
    assert.ok(template.configurations.some(({ id }) => id === template.defaultConfiguration));
    for (const { id, modules: selection } of template.configurations) {
      assert.ok(!configurations.has(id), `Duplicate configuration ${id}`);
      configurations.add(id);
      const selected = Object.entries(selection).map(([slot, ref]) => {
        const module = byRef.get(ref);
        assert.equal(module?.slot, slot, `${ref} must exist in slot ${slot}`);
        return module;
      });
      const provided = new Set([...template.capabilities, ...selected.flatMap((module) => module.provides)]);
      for (const module of selected) {
        assert.ok(module.requires.every((capability) => provided.has(capability)), `${id}: ${module.id} has a missing requirement`);
        assert.ok(module.conflicts.every((capability) => !provided.has(capability)), `${id}: ${module.id} has a conflict`);
      }
    }
  }
  assert.equal(configurations.size, 14);

  const benchmark = read('./benchmark-fixtures.json');
  assert.equal(benchmark.fixtures.length, 8);
  for (const fixture of benchmark.fixtures) {
    assert.ok(configurations.has(fixture.configuration));
    assert.ok(fixture.brief && fixture.scratchPrompt && fixture.prebuiltChecks.length && fixture.remainingChecks.length);
  }
});
