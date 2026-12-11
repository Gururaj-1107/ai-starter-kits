import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createCatalog, recommend } from '../catalog/engine.mjs';
import { catalogManifest } from '../catalog/schema.mjs';
import { roles } from '../ops/roles.mjs';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));

test('catalog declares distinct configurations with valid pinned modules', () => {
  const { templates, modules } = catalogManifest.parse(read('../catalog/catalog.json'));
  assert.deepEqual(Object.keys(roles).sort(), templates.filter(({ stack }) => stack === 'react-express-postgres').map(({ id }) => id).sort());
  const byRef = new Map(modules.map((module) => [`${module.id}@${module.version}`, module]));
  assert.equal(byRef.size, modules.length);
  const configurations = new Set();

  for (const template of templates) {
    assert.ok(template.discovery, `${template.id} needs a genre and at least one audience`);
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
  const benchmark = read('./benchmark-fixtures.json');
  assert.equal(new Set(benchmark.fixtures.map(({ id }) => id)).size, benchmark.fixtures.length);
  const covered = new Set(benchmark.fixtures.map(({ configuration }) => configuration));
  for (const template of templates) assert.ok(template.configurations.some(({ id }) => covered.has(id)), template.id);
  for (const fixture of benchmark.fixtures) {
    assert.ok(configurations.has(fixture.configuration));
    assert.ok(fixture.brief && fixture.scratchPrompt && fixture.prebuiltChecks.length && fixture.remainingChecks.length);
  }
});

test('a recurring plant care brief recommends the tested Compose configuration', () => {
  const catalog = createCatalog(read('../catalog/catalog.json'));
  const fixture = read('./benchmark-fixtures.json').fixtures.find(({ id }) => id === 'plant-care-location-filter');
  const [result] = recommend(catalog.templates, fixture.brief);
  assert.ok(result.score > 0);
  assert.equal(result.template.defaultConfiguration, fixture.configuration);
  assert.equal(result.template.configurations.length, 1);
});

test('a supplier quote comparison brief recommends the Compose configuration', () => {
  const catalog = createCatalog(read('../catalog/catalog.json'));
  const fixture = read('./benchmark-fixtures.json').fixtures.find(({ id }) => id === 'supplier-quotes-lead-time-sort');
  const [result] = recommend(catalog.templates, fixture.brief);
  assert.ok(result.score > 0);
  assert.equal(result.template.defaultConfiguration, fixture.configuration);
  assert.equal(result.template.configurations.length, 1);
});

test('a real-time chat brief recommends Relayroom', () => {
  const catalog = createCatalog(read('../catalog/catalog.json'));
  const fixture = read('./benchmark-fixtures.json').fixtures.find(({ id }) => id === 'chat-message-bookmarks');
  const [result] = recommend(catalog.templates, fixture.brief);
  assert.ok(result.score > 0);
  assert.equal(result.template.defaultConfiguration, fixture.configuration);
});
