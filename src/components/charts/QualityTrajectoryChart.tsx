'use client';

import dynamic from 'next/dynamic';
import { MonteCarloForecastOutput } from '@/lib/shelfLife';
import { SimulationStep } from '@/lib/simulator';

export interface QualityTrajectoryChartProps {
  steps: SimulationStep[];
  forecast: MonteCarloForecastOutput;
  initialQuality: number;
}

const QualityTrajectoryChartInner = dynamic(
  () => import('./QualityTrajectoryChartInner'),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[290px] w-full animate-pulse items-center justify-center rounded-xl border border-white/[0.06] bg-[#0C1729] text-xs text-[#8FA3BF]">
        Loading quality trajectory &amp; uncertainty cone...
      </div>
    ),
  }
);

export function QualityTrajectoryChart(props: QualityTrajectoryChartProps) {
  return <QualityTrajectoryChartInner {...props} />;
}
