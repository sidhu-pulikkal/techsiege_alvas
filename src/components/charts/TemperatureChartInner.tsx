'use client';

import { memo, useMemo } from 'react';
import ReactECharts from 'echarts-for-react';
import { SimulationStep } from '@/lib/simulator';
import { formatISTTimeOnly } from '@/lib/time';
import { CommodityConfig, Observation } from '@/lib/types';

function TemperatureChartInner({
  steps,
  observations,
  commodity,
}: {
  steps: SimulationStep[];
  observations: Observation[];
  commodity: CommodityConfig;
}) {
  const option = useMemo(() => {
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

    const markLines: {
      yAxis: number;
      name: string;
      lineStyle: { color: string; type: string };
    }[] = [
      {
        yAxis: commodity.setpointC,
        name: `Setpoint ${commodity.setpointC}°C`,
        lineStyle: { color: '#1F5C66', type: 'dashed' },
      },
    ];

    if (commodity.chillInjuryBelowC !== null) {
      markLines.push({
        yAxis: commodity.chillInjuryBelowC,
        name: `Chill-injury <${commodity.chillInjuryBelowC}°C`,
        lineStyle: { color: '#3E667D', type: 'dotted' },
      });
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
        data: times,
        axisLabel: { color: '#627075', fontSize: 10 },
        axisLine: { lineStyle: { color: '#DDE4E5' } },
      },
      yAxis: {
        type: 'value',
        name: '°C',
        nameTextStyle: { color: '#627075', fontSize: 11 },
        axisLabel: { color: '#627075', fontSize: 10 },
        splitLine: { lineStyle: { color: '#EDF1F1' } },
      },
      series: [
        {
          name: 'Cargo Temp (SIMULATED)',
          type: 'line',
          data: cargoTemps,
          smooth: true,
          showSymbol: false,
          lineStyle: { width: 2.2, color: '#1F5C66' },
          itemStyle: { color: '#1F5C66' },
          markArea: {
            silent: true,
            itemStyle: { color: 'rgba(31, 92, 102, 0.08)' },
            data: [
              [
                { yAxis: commodity.setpointC - 1.5 },
                { yAxis: commodity.setpointC + 1.5 },
              ],
            ],
          },
          markLine: {
            symbol: 'none',
            label: { color: '#627075', fontSize: 10, position: 'insideEndTop' },
            data: markLines,
          },
        },
        {
          name: 'Imputed Gap (ESTIMATED)',
          type: 'scatter',
          data: estimatedPoints,
          symbolSize: 7,
          itemStyle: { color: '#9A6700' },
        },
        {
          name: 'Discarded Outlier (Invalid)',
          type: 'scatter',
          data: invalidPoints,
          symbol: 'diamond',
          symbolSize: 8,
          itemStyle: { color: '#B91C1C' },
        },
        {
          name: 'Ambient Temp',
          type: 'line',
          data: ambientTemps,
          smooth: true,
          showSymbol: false,
          lineStyle: { width: 1.5, type: 'dashed', color: '#627075' },
          itemStyle: { color: '#627075' },
        },
      ],
    };
  }, [steps, observations, commodity]);

  return (
    <ReactECharts
      option={option}
      style={{ height: '290px', width: '100%' }}
      notMerge={true}
      lazyUpdate={true}
    />
  );
}

export default memo(TemperatureChartInner);
