import React from 'react';
import './quality-score.css';

export type QualitySummary = { total: number; rubricVersion: number; reviewedOn: string };

export function QualityBadge({ score, id }: { score?: QualitySummary | null; id?: string }) {
  return <span className="quality-badge" data-reviewed={Boolean(score)} id={id}>
    {score ? `Quality score · ${score.total}/100` : 'Awaiting evaluation'}
  </span>;
}

export function ThumbnailRating({ score, id }: { score?: QualitySummary | null; id: string }) {
  if (!score) return <span className="thumbnail-rating" id={id}>Awaiting evaluation</span>;
  const rating = Math.round(score.total / 2) / 10;
  const label = `Quality score · ${score.total}/100 (${rating.toFixed(1)} out of 5 stars)`;
  return <span className="thumbnail-rating" id={id} title={label}>
    <span className="sr-only">{label}</span>
    <span aria-hidden="true">{rating.toFixed(1)}</span>
    <svg aria-hidden="true" viewBox="0 0 100 20" width="80" height="16">
      <defs>
        <path id={id+'-star'} d="M10 1.2 12.7 6.8 19 7.7 14.4 12.1 15.5 18.4 10 15.4 4.5 18.4 5.6 12.1 1 7.7 7.3 6.8Z" />
        <clipPath id={id+'-fill'}><rect width={rating*20} height="20" /></clipPath>
      </defs>
      <g stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" fill="none">
        {[0,20,40,60,80].map(x => <use key={x} href={'#'+id+'-star'} x={x} />)}
      </g>
      <g clipPath={'url(#'+id+'-fill)'} fill="currentColor">
        {[0,20,40,60,80].map(x => <use key={x} href={'#'+id+'-star'} x={x} />)}
      </g>
    </svg>
  </span>;
}
