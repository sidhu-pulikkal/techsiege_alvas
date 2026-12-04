'use client';

import ReactECharts from 'echarts-for-react';
import { formatISTTimeOnly } from '@/lib/time';

export interface ComparisonSeriesInput {
  name: string;
  color: string;
  dashed?: boolean;
  points: { simTime: string; value: number }[];
}

export default function ComparisonChartInner({
  series,
  height = '300px',
}: {
  series: ComparisonSeriesInput[];
  height?: string;
}) {
  // Collect sorted unique timestamps across all overlaid scenarios
  const timestampSet = new Set<string>();
  for (const s of series) {
    for (const pt of s.points) {
      timestampSet.add(pt.simTime);
    }
  }
  const sortedTimes = Array.from(timestampSet).sort(
    (a, b) => new Date(a).getTime() - new Date(b).getTime()
  );
  const labels = sortedTimes.map((t) => formatISTTimeOnly(t));

  const echartsSeries = series.map((s) => {
    const map = new Map(s.points.map((p) => [p.simTime, p.value]));
    return {
      name: s.name,
      type: 'line',
      connectNulls: true,
      smooth: true,
      showSymbol: false,
      data: sortedTimes.map((t) => map.get(t) ?? null),
      lineStyle: {
        width: 2.5,
        color: s.color,
        type: s.dashed ? 'dashed' : 'solid',
      },
      itemStyle: { color: s.color },
    };
  });

  // Add subtle reference band lines on the first series
  if (echartsSeries.length > 0) {
    (echartsSeries[0] as Record<string, unknown>).markLine = {
      symbol: 'none',
      label: { color: '#8FA3BF', fontSize: 10, position: 'insideEndTop' },
      data: [
        {
          yAxis: 70,
          name: 'Good (70)',
          lineStyle: { color: '#28D7C0', type: 'dotted' },
        },
        {
          yAxis: 50,
          name: 'Watch (50)',
          lineStyle: { color: '#F5B942', type: 'dotted' },
        },
        {
          yAxis: 30,
          name: 'At risk (30)',
          lineStyle: { color: '#FF8A4C', type: 'dotted' },
        },
      ],
    };
  }

  const option = {
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'axis',
      backgroundColor: '#0B1322',
      borderColor: 'rgba(255,255,255,0.12)',
      textStyle: { color: '#E6EEF8', fontSize: 12 },
    },
    legend: {
      top: 0,
      left: 0,
      type: 'scroll',
      itemGap: 12,
      textStyle: { color: '#8FA3BF', fontSize: 11 },
      pageIconColor: '#28D7C0',
      pageTextStyle: { color: '#8FA3BF' },
    },
    grid: { top: 54, right: 20, bottom: 28, left: 48 },
    xAxis: {
      type: 'category',
      data: labels,
      axisLabel: { color: '#8FA3BF', fontSize: 10 },
      axisLine: { lineStyle: { color: 'rgba(255,255,255,0.12)' } },
    },
    yAxis: {
      type: 'value',
      min: 0,
      max: 100,
      name: 'QI',
      nameTextStyle: { color: '#8FA3BF', fontSize: 11 },
      axisLabel: { color: '#8FA3BF', fontSize: 10 },
      splitLine: { lineStyle: { color: 'rgba(255,255,255,0.06)' } },
    },
    series: echartsSeries,
  };

  return (
    <ReactECharts
      option={option}
      style={{ height, width: '100%' }}
      notMerge={true}
    />
  );
}
