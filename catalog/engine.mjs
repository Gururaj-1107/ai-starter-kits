import { catalogManifest, slots } from './schema.mjs';

export function createCatalog(raw) {
  const catalog = catalogManifest.parse(raw);
  const modules = new Map(catalog.modules.map((module) => [`${module.id}@${module.version}`, module]));
  const registry = new Map(catalog.features.map(item => [item.id+'@'+item.version,item]));
  if (registry.size !== catalog.features.length) throw new Error('Duplicate feature versions.');
  for (const item of registry.values()) {
    const paths = item.files.map(f=>f.output);
    if (!paths.includes('features/'+item.id+'.mjs') || !item.migrations.every(path=>paths.includes(path))
      || item.component !== 'features/panel.tsx' || item.tests.join() !== 'features/check.mjs'
      || !item.compatible.every(id=>catalog.templates.some(t=>t.id+'@'+t.version===id))) throw new Error('Invalid feature contract '+item.id);
  }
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
      const routes = new Set();
      const outputs = new Set([...template.files,...configuration.files,...selected.flatMap(m=>m.files)].map(f=>f.output.toLowerCase()));
      for (const ref of configuration.features) {
        const feature = registry.get(ref);
        if (!feature?.compatible.includes(template.id+'@'+template.version) ||
            (configuration.modules.database!==(['comments','notifications'].includes(feature.id)||feature.id==='csv-import'&&template.id==='warehouse'?'postgres@0.1.0':'sqlite@0.1.0'))
            || (template.id==='tracker'&&configuration.modules.auth!=='no-auth@0.1.0')) throw new Error('Incompatible feature '+ref);
        if (routes.has(feature.route)) throw new Error('Duplicate feature route '+feature.route);
        routes.add(feature.route);
        if(feature.route !== '/api/features/'+feature.id) throw new Error('Invalid feature route.');
        for (const {output} of feature.files) {
          if (outputs.has(output.toLowerCase())) throw new Error('Duplicate feature path '+output);
          outputs.add(output.toLowerCase());
        }
        selected.push(feature);
      }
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
      configurations.set(configuration.id, { template, configuration, modules: sorted.filter(m=>m.slot), features: sorted.filter(m=>!m.slot), capabilities: [...available] });
    }
  }

  return {
    templates: catalog.templates, features:catalog.features,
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
