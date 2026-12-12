import scorecards from '../catalog/quality-scorecards.json' with { type: 'json' };
import { qualityScore } from '../community/quality.mjs';

export function starterQuality({ id, version, defaultConfiguration }) {
  const entry = scorecards.starters[id];
  return entry?.version === version && entry.report.testedConfiguration === defaultConfiguration
    ? qualityScore(entry.report) : null;
}

export function curatedQuality(slug, version) {
  return qualityScore(scorecards.curated[`${slug}@${version}`]?.report);
}
