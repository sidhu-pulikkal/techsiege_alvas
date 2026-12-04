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
    className: 'border-[#4D9CFF]/30 bg-[#4D9CFF]/10 text-[#4D9CFF]',
  },
  LIVE_API: {
    label: 'LIVE API',
    className: 'border-[#28D7C0]/35 bg-[#28D7C0]/12 text-[#28D7C0]',
  },
  ESTIMATED: {
    label: 'ESTIMATED',
    className: 'border-[#F5B942]/35 bg-[#F5B942]/10 text-[#F5B942]',
  },
  ASSUMED: {
    label: 'ASSUMED',
    className: 'border-[#8FA3BF]/30 bg-[#8FA3BF]/10 text-[#8FA3BF]',
  },
  FALLBACK: {
    label: 'FALLBACK',
    className: 'border-[#FF8A4C]/35 bg-[#FF8A4C]/12 text-[#FF8A4C]',
  },
};

export function SourceBadge({ source, detail }: SourceBadgeProps) {
  const cfg = BADGE_CONFIG[source];
  return (
    <span
      title={detail}
      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${cfg.className}`}
    >
      <span>{cfg.label}</span>
    </span>
  );
}
