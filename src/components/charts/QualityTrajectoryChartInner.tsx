'use client';

import { memo, useMemo } from 'react';
import ReactECharts from 'echarts-for-react';
import { ASSUMPTIONS } from '@/config/assumptions';
import { MonteCarloForecastOutput } from '@/lib/shelfLife';
import { SimulationStep } from '@/lib/simulator';
import { formatISTTimeOnly } from '@/lib/time';

function QualityTrajectoryChartInner({
  steps,
  forecast,
  initialQuality,
}: {
  steps: SimulationStep[];
  forecast: MonteCarloForecastOutput;
  initialQuality: number;
}) {
  const option = useMemo(() => {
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

    const prefixNulls = Array.from(
      { length: Math.max(0, pastLength - 1) },
      () => null
    );

    const p50Series = [
      ...prefixNulls,
      lastPastQi,
      ...futurePoints.map((p) => p.p50),
    ];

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
        data: ['Observed Sim QI', 'P50 Forecast (Model Estimate)'],
      },
      grid: { top: 52, right: 20, bottom: 28, left: 48 },
      xAxis: {
        type: 'category',
        data: allTimes,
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
          areaStyle: { color: 'rgba(62, 102, 125, 0.16)' },
          tooltip: { show: false },
        },
        {
          name: 'Observed Sim QI',
          type: 'line',
          data: historicalSeries,
          smooth: true,
          showSymbol: false,
          lineStyle: { width: 2.2, color: '#1F5C66' },
          itemStyle: { color: '#1F5C66' },
          markLine: {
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
              {
                yAxis: lossThresholdQi,
                name: 'Loss threshold (c>=0.90)',
                lineStyle: { color: '#B91C1C', type: 'dashed' },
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
          lineStyle: { width: 2.2, type: 'dashed', color: '#3E667D' },
          itemStyle: { color: '#3E667D' },
        },
      ],
    };
  }, [steps, forecast, initialQuality]);

  return (
    <ReactECharts
      option={option}
      style={{ height: '290px', width: '100%' }}
      notMerge={true}
      lazyUpdate={true}
    />
  );
}

export default memo(QualityTrajectoryChartInner);
