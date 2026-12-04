'use client';

import dynamic from 'next/dynamic';
import { SimulationStep } from '@/lib/simulator';
import { CommodityConfig, Observation } from '@/lib/types';

export interface TemperatureChartProps {
  steps: SimulationStep[];
  observations: Observation[];
  commodity: CommodityConfig;
}

const TemperatureChartInner = dynamic(() => import('./TemperatureChartInner'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[290px] w-full animate-pulse items-center justify-center rounded-xl border border-white/[0.06] bg-[#0C1729] text-xs text-[#8FA3BF]">
      Loading temperature telemetry chart...
    </div>
  ),
});

export function TemperatureChart(props: TemperatureChartProps) {
  return <TemperatureChartInner {...props} />;
}
