'use client';

import { DataSourceType } from '@/lib/types';

interface SourceBadgeProps {
  source: DataSourceType;
  detail?: string;
}

const BADGE_CONFIG: Record<
  DataSourceType,
  { label: string; className: string }
> = {
  SIMULATED: {
    label: 'SIMULATED',
    className: 'border-[#C8D7E0] bg-[#EEF4F7] text-[#2F5266]',
  },
  LIVE_API: {
    label: 'LIVE API',
    className: 'border-[#B8D7DC] bg-[#E8F3F5] text-[#153F46]',
  },
  ESTIMATED: {
    label: 'ESTIMATED',
    className: 'border-[#E6D3A3] bg-[#FBF6E8] text-[#7A5200]',
  },
  ASSUMED: {
    label: 'ASSUMED',
    className: 'border-[#D5DCDD] bg-[#F1F4F4] text-[#4C595E]',
  },
  FALLBACK: {
    label: 'FALLBACK',
    className: 'border-[#E9C8B6] bg-[#FDF1EB] text-[#9A3A12]',
  },
};

export function SourceBadge({ source, detail }: SourceBadgeProps) {
  const cfg = BADGE_CONFIG[source];
  return (
    <span
      title={detail}
      className={`inline-flex shrink-0 items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap ${cfg.className}`}
    >
      {cfg.label}
    </span>
  );
}
