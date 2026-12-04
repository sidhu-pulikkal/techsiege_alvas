'use client';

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
  { text: string; classes: string; Icon: typeof CheckCircle2 }
> = {
  Good: {
    text: 'Good',
    classes: 'border-[#B5D6DA] bg-[#E7F3F4] text-[#153F46]',
    Icon: CheckCircle2,
  },
  Watch: {
    text: 'Watch',
    classes: 'border-[#E6CFA0] bg-[#FBF5E4] text-[#7A5200]',
    Icon: Eye,
  },
  'At risk': {
    text: 'At risk',
    classes: 'border-[#E8C1AC] bg-[#FCF0EA] text-[#9C3810]',
    Icon: AlertTriangle,
  },
  Critical: {
    text: 'Critical',
    classes: 'border-[#E7B6BC] bg-[#FBECEF] text-[#9F1D35]',
    Icon: AlertOctagon,
  },
  Blocked: {
    text: 'Blocked',
    classes: 'border-[#E7B6BC] bg-[#FBECEF] text-[#9F1D35]',
    Icon: Ban,
  },
};

export function StatusChip({ level }: { level: StatusChipLevel }) {
  const { text, classes, Icon } = CHIP_STYLES[level];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${classes}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span>{text}</span>
    </span>
  );
}
