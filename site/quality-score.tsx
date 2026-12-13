import React from 'react';
import './quality-score.css';

export type QualitySummary = { total: number; rubricVersion: number; reviewedOn: string };

export function QualityBadge({ score, id }: { score?: QualitySummary | null; id?: string }) {
  return <span className="quality-badge" data-reviewed={Boolean(score)} id={id}>
    {score ? `Quality score · ${score.total}/100` : 'Awaiting evaluation'}
  </span>;
}
