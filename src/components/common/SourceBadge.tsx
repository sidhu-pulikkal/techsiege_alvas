'use client';

import { CSSProperties } from 'react';
import { DataSourceType } from '@/lib/types';

interface SourceBadgeProps {
  source: DataSourceType;
  detail?: string;
}

const BADGE_CONFIG: Record<
  DataSourceType,
  { label: string; style: CSSProperties }
> = {
  SIMULATED: {
    label: 'SIMULATED',
    style: {
      color: 'var(--cg-secondary-text)',
      backgroundColor: 'var(--cg-secondary-tint)',
      borderColor: 'var(--cg-secondary)',
    },
  },
  LIVE_API: {
    label: 'LIVE API',
    style: {
      color: 'var(--cg-status-good-text)',
      backgroundColor: 'var(--cg-status-good-bg)',
      borderColor: 'var(--cg-status-good-border)',
    },
  },
  ESTIMATED: {
    label: 'ESTIMATED',
    style: {
      color: 'var(--cg-status-watch-text)',
      backgroundColor: 'var(--cg-status-watch-bg)',
      borderColor: 'var(--cg-status-watch-border)',
    },
  },
  ASSUMED: {
    label: 'ASSUMED',
    style: {
      color: 'var(--cg-badge-neutral-text)',
      backgroundColor: 'var(--cg-badge-neutral-bg)',
      borderColor: 'var(--cg-badge-neutral-border)',
    },
  },
  FALLBACK: {
    label: 'FALLBACK',
    style: {
      color: 'var(--cg-status-risk-text)',
      backgroundColor: 'var(--cg-status-risk-bg)',
      borderColor: 'var(--cg-status-risk-border)',
    },
  },
};

export function SourceBadge({ source, detail }: SourceBadgeProps) {
  const cfg = BADGE_CONFIG[source];
  return (
    <span
      title={detail}
      style={cfg.style}
      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
    >
      <span>{cfg.label}</span>
    </span>
  );
}
