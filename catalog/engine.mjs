import { catalogManifest, slots } from './schema.mjs';

export function createCatalog(raw) {
  const catalog = catalogManifest.parse(raw);
  const modules = new Map(catalog.modules.map((module) => [`${module.id}@${module.version}`, module]));
  const configurations = new Map();
  if (modules.size !== catalog.modules.length) throw new Error('Duplicate module versions.');
  if (new Set(catalog.templates.map(({ id }) => id)).size !== catalog.templates.length) {
    throw new Error('Duplicate template IDs.');
  }

  for (const template of catalog.templates) {
    if (!template.configurations.some(({ id }) => id === template.defaultConfiguration)) {
      throw new Error(`${template.name} has no valid default configuration.`);
    }
    for (const configuration of template.configurations) {
      if (configurations.has(configuration.id)) throw new Error(`Duplicate configuration ${configuration.id}.`);
      const selected = slots.map((slot) => {
        const reference = configuration.modules[slot];
        const module = modules.get(reference);
        if (!module || module.slot !== slot) throw new Error(`${reference} is unavailable for ${slot}.`);
        return module;
      });
      const base = new Set(template.capabilities);
      const available = new Set([...base, ...selected.flatMap(({ provides }) => provides)]);
      const sorted = [];
      const visiting = new Set();
      const visited = new Set();
      function visit(module) {
        if (visiting.has(module)) throw new Error(`Module dependency cycle in ${configuration.id}.`);
        if (visited.has(module)) return;
        visiting.add(module);
        for (const conflict of module.conflicts) {
          if (available.has(conflict)) throw new Error(`${module.id} conflicts with ${conflict}.`);
        }
        for (const requirement of module.requires) {
          if (base.has(requirement)) continue;
          const providers = selected.filter((candidate) => candidate.provides.includes(requirement));
          if (providers.length !== 1) throw new Error(`${module.id} needs exactly one provider for ${requirement}.`);
          visit(providers[0]);
        }
        visiting.delete(module);
        visited.add(module);
        sorted.push(module);
      }
      selected.forEach(visit);
      configurations.set(configuration.id, { template, configuration, modules: sorted, capabilities: [...available] });
    }
  }

  return {
    templates: catalog.templates,
    modules: catalog.modules,
    resolve(id) {
      const result = configurations.get(id);
      if (!result) throw new Error(`Configuration ${id} is unavailable. Choose a tested configuration.`);
      return result;
    },
  };
}

const normalize = (text) => text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)?.join(' ') ?? '';

export function recommend(templates, brief) {
  const input = ` ${normalize(brief)} `;
  return templates.map((template) => {
    const matches = template.keywords.filter((keyword) => input.includes(` ${normalize(keyword)} `));
    const score = matches.reduce((total, match) => total + normalize(match).split(' ').length, 0);
    return { template, matches, score };
  }).sort((left, right) => right.score - left.score);
}
