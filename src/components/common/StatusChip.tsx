'use client';

import { CSSProperties } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Ban,
  CheckCircle2,
  Eye,
} from 'lucide-react';
import { RiskLevel } from '@/lib/types';

export type StatusChipLevel = RiskLevel | 'Blocked';

const CHIP_STYLES: Record<
  StatusChipLevel,
  { text: string; style: CSSProperties; Icon: typeof CheckCircle2 }
> = {
  Good: {
    text: 'Good',
    style: {
      color: 'var(--cg-status-good-text)',
      backgroundColor: 'var(--cg-status-good-bg)',
      borderColor: 'var(--cg-status-good-border)',
    },
    Icon: CheckCircle2,
  },
  Watch: {
    text: 'Watch',
    style: {
      color: 'var(--cg-status-watch-text)',
      backgroundColor: 'var(--cg-status-watch-bg)',
      borderColor: 'var(--cg-status-watch-border)',
    },
    Icon: Eye,
  },
  'At risk': {
    text: 'At risk',
    style: {
      color: 'var(--cg-status-risk-text)',
      backgroundColor: 'var(--cg-status-risk-bg)',
      borderColor: 'var(--cg-status-risk-border)',
    },
    Icon: AlertTriangle,
  },
  Critical: {
    text: 'Critical',
    style: {
      color: 'var(--cg-status-critical-text)',
      backgroundColor: 'var(--cg-status-critical-bg)',
      borderColor: 'var(--cg-status-critical-border)',
    },
    Icon: AlertOctagon,
  },
  Blocked: {
    text: 'Blocked',
    style: {
      color: 'var(--cg-status-critical-text)',
      backgroundColor: 'var(--cg-status-critical-bg)',
      borderColor: 'var(--cg-status-critical-border)',
    },
    Icon: Ban,
  },
};

export function StatusChip({ level }: { level: StatusChipLevel }) {
  const { text, style, Icon } = CHIP_STYLES[level];
  return (
    <span
      style={style}
      className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold"
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{text}</span>
    </span>
  );
}
