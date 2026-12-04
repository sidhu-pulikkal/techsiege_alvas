'use client';

import dynamic from 'next/dynamic';
import { ComparisonSeriesInput } from './ComparisonChartInner';

const ComparisonChartInner = dynamic(() => import('./ComparisonChartInner'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[300px] w-full items-center justify-center rounded-md border border-[#DDE4E5] bg-[#F5F7F7] text-xs text-[#627075]">
      Loading scenario comparison chart...
    </div>
  ),
});

export function ComparisonChart({
  series,
  height,
}: {
  series: ComparisonSeriesInput[];
  height?: string;
}) {
  return <ComparisonChartInner series={series} height={height} />;
}
