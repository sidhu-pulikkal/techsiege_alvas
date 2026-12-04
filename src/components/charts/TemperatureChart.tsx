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
    <div className="flex h-[290px] w-full items-center justify-center rounded-md border border-[#DDE4E5] bg-[#F5F7F7] text-xs text-[#627075]">
      Loading temperature chart...
    </div>
  ),
});

export function TemperatureChart(props: TemperatureChartProps) {
  return <TemperatureChartInner {...props} />;
}
