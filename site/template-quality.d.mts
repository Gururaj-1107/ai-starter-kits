import type { QualitySummary } from './quality-score';

export function starterQuality(starter: { id: string; version: string; defaultConfiguration: string }): QualitySummary | null;
export function curatedQuality(slug: string, version: string): QualitySummary | null;
