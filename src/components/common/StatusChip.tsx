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
    classes: 'border-[#28D7C0]/35 bg-[#28D7C0]/12 text-[#28D7C0]',
    Icon: CheckCircle2,
  },
  Watch: {
    text: 'Watch',
    classes: 'border-[#F5B942]/35 bg-[#F5B942]/12 text-[#F5B942]',
    Icon: Eye,
  },
  'At risk': {
    text: 'At risk',
    classes: 'border-[#FF8A4C]/35 bg-[#FF8A4C]/12 text-[#FF8A4C]',
    Icon: AlertTriangle,
  },
  Critical: {
    text: 'Critical',
    classes: 'border-[#FF5470]/35 bg-[#FF5470]/12 text-[#FF5470]',
    Icon: AlertOctagon,
  },
  Blocked: {
    text: 'Blocked',
    classes: 'border-[#FF5470]/45 bg-[#FF5470]/15 text-[#FF5470]',
    Icon: Ban,
  },
};

export function StatusChip({ level }: { level: StatusChipLevel }) {
  const { text, classes, Icon } = CHIP_STYLES[level];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${classes}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{text}</span>
    </span>
  );
}
