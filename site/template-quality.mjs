import summaries from 'virtual:quality-summaries';

export function starterQuality({ id, version, defaultConfiguration }) {
  const entry = summaries.starters[id];
  return entry?.version === version && entry.testedConfiguration === defaultConfiguration
    ? entry.score : null;
}

export function curatedQuality(slug, version) {
  return summaries.curated[`${slug}@${version}`] ?? null;
}
