'use client';

import { memo, useMemo } from 'react';
import ReactECharts from 'echarts-for-react';
import { formatISTTimeOnly } from '@/lib/time';

export interface ComparisonSeriesInput {
  name: string;
  color: string;
  dashed?: boolean;
  points: { simTime: string; value: number }[];
}

function ComparisonChartInner({
  series,
  height = '300px',
}: {
  series: ComparisonSeriesInput[];
  height?: string;
}) {
  const option = useMemo(() => {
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
          width: 2.2,
          color: s.color,
          type: s.dashed ? 'dashed' : 'solid',
        },
        itemStyle: { color: s.color },
      };
    });

    if (echartsSeries.length > 0) {
      (echartsSeries[0] as Record<string, unknown>).markLine = {
        symbol: 'none',
        label: { color: '#627075', fontSize: 10, position: 'insideEndTop' },
        data: [
          {
            yAxis: 70,
            name: 'Good (70)',
            lineStyle: { color: '#1F5C66', type: 'dotted' },
          },
          {
            yAxis: 50,
            name: 'Watch (50)',
            lineStyle: { color: '#9A6700', type: 'dotted' },
          },
          {
            yAxis: 30,
            name: 'At risk (30)',
            lineStyle: { color: '#B45309', type: 'dotted' },
          },
        ],
      };
    }

    return {
      animation: false,
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        backgroundColor: '#FFFFFF',
        borderColor: '#DDE4E5',
        borderWidth: 1,
        textStyle: { color: '#1B2326', fontSize: 12 },
      },
      legend: {
        top: 0,
        left: 0,
        type: 'scroll',
        itemGap: 12,
        textStyle: { color: '#627075', fontSize: 11 },
        pageIconColor: '#1F5C66',
        pageTextStyle: { color: '#627075' },
      },
      grid: { top: 52, right: 20, bottom: 28, left: 48 },
      xAxis: {
        type: 'category',
        data: labels,
        axisLabel: { color: '#627075', fontSize: 10 },
        axisLine: { lineStyle: { color: '#DDE4E5' } },
      },
      yAxis: {
        type: 'value',
        min: 0,
        max: 100,
        name: 'QI',
        nameTextStyle: { color: '#627075', fontSize: 11 },
        axisLabel: { color: '#627075', fontSize: 10 },
        splitLine: { lineStyle: { color: '#EDF1F1' } },
      },
      series: echartsSeries,
    };
  }, [series]);

  return (
    <ReactECharts
      option={option}
      style={{ height, width: '100%' }}
      notMerge={true}
      lazyUpdate={true}
    />
  );
}

export default memo(ComparisonChartInner);
