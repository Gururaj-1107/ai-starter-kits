import scorecards from '../catalog/quality-scorecards.json' with { type: 'json' };
import { qualityReport } from '../community/quality.mjs';

export function starterQuality({ id, version, defaultConfiguration }) {
  const entry = scorecards.starters[id];
  return entry?.version === version && entry.report.testedConfiguration === defaultConfiguration
    ? qualityReport(entry.report) : null;
}

export function curatedQuality(slug, version) {
  return qualityReport(scorecards.curated[`${slug}@${version}`]?.report);
}
