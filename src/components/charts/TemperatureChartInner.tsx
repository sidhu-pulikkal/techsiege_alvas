'use client';

import ReactECharts from 'echarts-for-react';
import { SimulationStep } from '@/lib/simulator';
import { formatISTTimeOnly } from '@/lib/time';
import { CommodityConfig, Observation } from '@/lib/types';

export default function TemperatureChartInner({
  steps,
  observations,
  commodity,
}: {
  steps: SimulationStep[];
  observations: Observation[];
  commodity: CommodityConfig;
}) {
  const times = steps.map((s) => formatISTTimeOnly(s.simTime));
  const cargoTemps = steps.map((s) => s.effectiveTempC);
  const ambientTemps = steps.map((s) => s.ambientTempC);

  const estimatedPoints = steps.map((s, idx) =>
    observations[idx]?.sourceType === 'ESTIMATED' ? s.effectiveTempC : null
  );
  const invalidPoints = steps.map((s, idx) => {
    const obs = observations[idx];
    return obs?.validity === 'invalid' && s.rawTempC !== null ? s.rawTempC : null;
  });

  const markLines: { yAxis: number; name: string; lineStyle: { color: string; type: string } }[] =
    [
      {
        yAxis: commodity.setpointC,
        name: `Setpoint ${commodity.setpointC}°C`,
        lineStyle: { color: '#28D7C0', type: 'dashed' },
      },
    ];

  if (commodity.chillInjuryBelowC !== null) {
    markLines.push({
      yAxis: commodity.chillInjuryBelowC,
      name: `Chill-injury <${commodity.chillInjuryBelowC}°C`,
      lineStyle: { color: '#4D9CFF', type: 'dotted' },
    });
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
      data: times,
      axisLabel: { color: '#8FA3BF', fontSize: 10 },
      axisLine: { lineStyle: { color: 'rgba(255,255,255,0.12)' } },
    },
    yAxis: {
      type: 'value',
      name: '°C',
      nameTextStyle: { color: '#8FA3BF', fontSize: 11 },
      axisLabel: { color: '#8FA3BF', fontSize: 10 },
      splitLine: { lineStyle: { color: 'rgba(255,255,255,0.06)' } },
    },
    series: [
      {
        name: 'Cargo Temp (SIMULATED)',
        type: 'line',
        data: cargoTemps,
        smooth: true,
        showSymbol: false,
        lineStyle: { width: 2.5, color: '#28D7C0' },
        itemStyle: { color: '#28D7C0' },
        markArea: {
          silent: true,
          itemStyle: { color: 'rgba(40, 215, 192, 0.08)' },
          data: [
            [
              { yAxis: commodity.setpointC - 1.5 },
              { yAxis: commodity.setpointC + 1.5 },
            ],
          ],
        },
        markLine: {
          symbol: 'none',
          label: { color: '#8FA3BF', fontSize: 10, position: 'insideEndTop' },
          data: markLines,
        },
      },
      {
        name: 'Imputed Gap (ESTIMATED)',
        type: 'scatter',
        data: estimatedPoints,
        symbolSize: 7,
        itemStyle: { color: '#F5B942' },
      },
      {
        name: 'Discarded Outlier (Invalid)',
        type: 'scatter',
        data: invalidPoints,
        symbol: 'diamond',
        symbolSize: 8,
        itemStyle: { color: '#FF5470' },
      },
      {
        name: 'Ambient Temp',
        type: 'line',
        data: ambientTemps,
        smooth: true,
        showSymbol: false,
        lineStyle: { width: 1.5, type: 'dashed', color: '#8FA3BF' },
        itemStyle: { color: '#8FA3BF' },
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
