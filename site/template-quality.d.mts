import type { QualityReport } from './quality-score';

export function starterQuality(starter: { id: string; version: string; defaultConfiguration: string }): QualityReport | null;
export function curatedQuality(slug: string, version: string): QualityReport | null;
