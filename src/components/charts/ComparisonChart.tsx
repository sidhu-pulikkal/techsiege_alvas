'use client';

import dynamic from 'next/dynamic';
import { ComparisonSeriesInput } from './ComparisonChartInner';

const ComparisonChartInner = dynamic(() => import('./ComparisonChartInner'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[300px] w-full animate-pulse items-center justify-center rounded-xl border border-white/[0.06] bg-[#0C1729] text-xs text-[#8FA3BF]">
      Loading scenario trajectory comparison...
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
