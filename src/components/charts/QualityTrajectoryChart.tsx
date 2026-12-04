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
      <div className="flex h-[290px] w-full items-center justify-center rounded-md border border-[#DDE4E5] bg-[#F5F7F7] text-xs text-[#627075]">
        Loading quality trajectory chart...
      </div>
    ),
  }
);

export function QualityTrajectoryChart(props: QualityTrajectoryChartProps) {
  return <QualityTrajectoryChartInner {...props} />;
}
