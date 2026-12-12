import React from 'react';
import './quality-score.css';

type QualitySummary = { total: number; rubricVersion: number; reviewedOn: string };
export type QualityReport = QualitySummary & {
  testedConfiguration: string;
  factors: { id: string; label: string; points: number; weight: number; note: string }[];
};

export function QualityBadge({ score, id }: { score?: QualitySummary | null; id?: string }) {
  return <span className="quality-badge" data-reviewed={Boolean(score)} id={id}>
    {score ? `Quality score · ${score.total}/100` : 'Awaiting evaluation'}
  </span>;
}

export function QualityBreakdown({ score, version }: { score?: QualityReport | null; version: string }) {
  if (!score) return <p className="quality-unreviewed"><QualityBadge score={null} /></p>;
  return <details className="quality-breakdown">
    <summary><QualityBadge score={score} /><span>View breakdown</span></summary>
    <p className="quality-review-meta">
      v{version} · {score.testedConfiguration} · Reviewed <time dateTime={score.reviewedOn}>{score.reviewedOn}</time> · Rubric v{score.rubricVersion}
    </p>
    <dl className="quality-factors">{score.factors.map(({ id, label, points, weight, note }) => <div key={id}>
      <dt><span>{label}</span><strong>{points} / {weight}</strong></dt>
      <dd>{note}</dd>
    </div>)}</dl>
  </details>;
}
