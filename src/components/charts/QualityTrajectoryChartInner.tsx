'use client';

import ReactECharts from 'echarts-for-react';
import { ASSUMPTIONS } from '@/config/assumptions';
import { MonteCarloForecastOutput } from '@/lib/shelfLife';
import { SimulationStep } from '@/lib/simulator';
import { formatISTTimeOnly } from '@/lib/time';

export default function QualityTrajectoryChartInner({
  steps,
  forecast,
  initialQuality,
}: {
  steps: SimulationStep[];
  forecast: MonteCarloForecastOutput;
  initialQuality: number;
}) {
  const pastTimes = steps.map((s) => formatISTTimeOnly(s.simTime));
  const futurePoints = forecast.trajectory.slice(1);
  const futureTimes = futurePoints.map((pt) => formatISTTimeOnly(pt.simTime));
  const allTimes = [...pastTimes, ...futureTimes];

  const pastLength = pastTimes.length;
  const lastPastQi = steps[pastLength - 1]?.qualityIndex ?? initialQuality;

  const historicalSeries = [
    ...steps.map((s) => s.qualityIndex),
    ...futurePoints.map(() => null),
  ];

  // Connect forecast smoothly from the final simulated point
  const prefixNulls = Array.from(
    { length: Math.max(0, pastLength - 1) },
    () => null
  );

  const p50Series = [
    ...prefixNulls,
    lastPastQi,
    ...futurePoints.map((p) => p.p50),
  ];

  // Stacked area trick for P10..P90 uncertainty band
  const p10Base = [
    ...prefixNulls,
    lastPastQi,
    ...futurePoints.map((p) => p.p10),
  ];
  const bandSpan = [
    ...prefixNulls,
    0,
    ...futurePoints.map((p) => Number(Math.max(0, p.p90 - p.p10).toFixed(2))),
  ];

  const lossThresholdQi = Number(
    (initialQuality * (1 - ASSUMPTIONS.lossThresholdConsumedLife)).toFixed(1)
  );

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
      data: ['Observed Sim QI', 'P50 Forecast (Model Estimate)'],
    },
    grid: { top: 54, right: 20, bottom: 28, left: 48 },
    xAxis: {
      type: 'category',
      data: allTimes,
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
    series: [
      {
        name: 'P10 Floor',
        type: 'line',
        data: p10Base,
        stack: 'qi-band',
        symbol: 'none',
        lineStyle: { opacity: 0 },
        tooltip: { show: false },
      },
      {
        name: 'P10–P90 Band',
        type: 'line',
        data: bandSpan,
        stack: 'qi-band',
        symbol: 'none',
        lineStyle: { opacity: 0 },
        areaStyle: { color: 'rgba(77, 156, 255, 0.22)' },
        tooltip: { show: false },
      },
      {
        name: 'Observed Sim QI',
        type: 'line',
        data: historicalSeries,
        smooth: true,
        showSymbol: false,
        lineStyle: { width: 2.5, color: '#28D7C0' },
        itemStyle: { color: '#28D7C0' },
        markLine: {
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
            {
              yAxis: lossThresholdQi,
              name: `Loss threshold (c≥0.90)`,
              lineStyle: { color: '#FF5470', type: 'dashed' },
            },
          ],
        },
      },
      {
        name: 'P50 Forecast (Model Estimate)',
        type: 'line',
        data: p50Series,
        smooth: true,
        showSymbol: false,
        lineStyle: { width: 2.5, type: 'dashed', color: '#4D9CFF' },
        itemStyle: { color: '#4D9CFF' },
      },
    ],
  };

  return (
    <ReactECharts
      option={option}
      style={{ height: '290px', width: '100%' }}
      notMerge={true}
    />
  );
}
