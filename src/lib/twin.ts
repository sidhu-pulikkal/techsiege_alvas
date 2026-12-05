import { ASSUMPTIONS } from '@/config/assumptions';
import { COMMODITIES } from '@/config/commodities';
import { hashStringToSeed } from '@/lib/prng';
import {
  classifyRiskBand,
  MonteCarloForecastOutput,
  runMonteCarloForecast,
} from '@/lib/shelfLife';
import { SimulationTimeline } from '@/lib/simulator';
import { addMinutesISO, diffMinutes } from '@/lib/time';
import { RiskFactor, Shipment, TwinSnapshot } from '@/lib/types';
import { CorridorWeatherData, getBlendedAmbientTempAtMs } from '@/lib/weather';

/**
 * Builds a complete Digital Twin snapshot from a SimulationTimeline,
 * running the 200-run Monte Carlo forecast for arrival uncertainty and
 * computing plain-language topFactors ("why did risk change?").
 */
export interface TwinAnalysis {
  snapshot: TwinSnapshot;
  forecast: MonteCarloForecastOutput;
}

export function buildTwinSnapshot(
  shipment: Shipment,
  timeline: SimulationTimeline,
  weatherData?: CorridorWeatherData
): TwinSnapshot {
  return buildTwinAnalysis(shipment, timeline, weatherData).snapshot;
}

export function buildTwinAnalysis(
  shipment: Shipment,
  timeline: SimulationTimeline,
  weatherData?: CorridorWeatherData
): TwinAnalysis {
  const commodity = COMMODITIES[shipment.commodityId];
  const latest = timeline.steps[timeline.steps.length - 1];
  const simTime = latest?.simTime ?? timeline.untilSimTime;
  const simMs = new Date(simTime).getTime();

  const activeEvents = shipment.events.filter((ev) => {
    const startMs = new Date(ev.startSimTime).getTime();
    const endMs = startMs + ev.durationMinutes * 60_000;
    return simMs >= startMs && simMs < endMs;
  });

  // Remaining active delay minutes push out ETA
  const remainingDelayMinutes = activeEvents
    .filter((e) => e.type === 'transport_delay')
    .reduce((maxRem, ev) => {
      const endMs =
        new Date(ev.startSimTime).getTime() + ev.durationMinutes * 60_000;
      return Math.max(maxRem, Math.max(0, (endMs - simMs) / 60_000));
    }, 0);

  const remainingTravelHours =
    latest.distanceRemainingKm > 0
      ? latest.distanceRemainingKm / Math.max(1, shipment.route.avgSpeedKmh) +
        remainingDelayMinutes / 60
      : 0;

  const eta = addMinutesISO(simTime, Math.round(remainingTravelHours * 60));

  // Upcoming & ongoing events from simTime onward for Monte Carlo forecast
  const futureEvents = shipment.events.filter((ev) => {
    const endMs =
      new Date(ev.startSimTime).getTime() + ev.durationMinutes * 60_000;
    return endMs > simMs;
  });

  const mcSeed =
    shipment.seed ^ hashStringToSeed(`${shipment.id}:${simTime}:${shipment.events.length}`);

  const simStartMs = simMs;
  const forecast = runMonteCarloForecast({
    seed: mcSeed,
    simTimeIso: simTime,
    initialQuality: shipment.initialQuality,
    currentConsumedLife: latest.consumedLife,
    currentTempC: latest.effectiveTempC,
    commodity,
    remainingTravelHours,
    ambientTempAtOffsetHours: (offsetHours) => {
      const futureMs = simStartMs + offsetHours * 3_600_000;
      const fracProgress =
        remainingTravelHours > 0
          ? latest.progress +
            (1 - latest.progress) * Math.min(1, offsetHours / remainingTravelHours)
          : 1;
      return getBlendedAmbientTempAtMs(futureMs, fracProgress, weatherData).tempC;
    },
    activeAndFutureEvents: futureEvents,
    dataCompletenessPct: timeline.validation.dataCompletenessPct,
    hasLongGap: timeline.validation.hasLongGap,
    hasSuspectDrift: timeline.validation.hasSuspectDrift,
  });

  // Plain-language "why did risk change?" factors derived strictly from observed simulation stats
  const topFactors: RiskFactor[] = [];
  if (timeline.stats.hoursReeferFailed > 0) {
    topFactors.push({
      label: 'Refrigeration Failure Exposure',
      detail: `${timeline.stats.hoursReeferFailed.toFixed(1)}h without active cooling (cargo peaked at ${timeline.stats.peakCargoTempC}°C vs ${commodity.setpointC}°C setpoint).`,
      impact: 'high',
    });
  }
  if (timeline.stats.hoursAboveSetpoint > 0) {
    topFactors.push({
      label: 'Hours Above Setpoint',
      detail: `${timeline.stats.hoursAboveSetpoint.toFixed(1)}h spent more than 1°C above target ${commodity.setpointC}°C (Q10=${commodity.q10} accelerates quality loss).`,
      impact: timeline.stats.hoursAboveSetpoint >= 1 ? 'high' : 'medium',
    });
  }
  if (timeline.stats.delayMinutes > 0) {
    topFactors.push({
      label: 'Transit Delay Accumulated',
      detail: `${timeline.stats.delayMinutes} min stopped in transit, extending thermal exposure before arrival.`,
      impact: timeline.stats.delayMinutes >= 60 ? 'high' : 'medium',
    });
  }
  if (timeline.stats.heatWaveHours > 0) {
    topFactors.push({
      label: 'Ambient Heat Wave',
      detail: `${timeline.stats.heatWaveHours.toFixed(1)}h under elevated ambient conditions (peaked at ${timeline.stats.peakAmbientTempC}°C).`,
      impact: 'medium',
    });
  }
  if (timeline.validation.insufficientData || timeline.validation.hasLongGap || timeline.validation.estimatedCount > 0) {
    topFactors.push({
      label: 'Telemetry Reliability & Gaps',
      detail: `${timeline.validation.dataCompletenessPct}% completeness (${timeline.validation.estimatedCount} imputed ESTIMATED points, max gap ${timeline.validation.maxGapMinutes}m).`,
      impact: timeline.validation.insufficientData ? 'high' : 'low',
    });
  }
  if (topFactors.length === 0) {
    topFactors.push({
      label: 'Controlled Setpoint Cruise',
      detail: `Cargo tracking near ${commodity.setpointC}°C setpoint over ${Math.max(0, diffMinutes(simTime, shipment.plannedDeparture) / 60).toFixed(1)}h elapsed.`,
      impact: 'low',
    });
  }

  const riskLevel = classifyRiskBand(latest.qualityIndex);

  const snapshot: TwinSnapshot = {
    snapshotId: `snap-${shipment.id}-${timeline.steps.length}`,
    shipmentId: shipment.id,
    simTime,
    position: {
      lat: latest.lat,
      lon: latest.lon,
      headingDeg: latest.headingDeg,
      distanceCoveredKm: latest.distanceCoveredKm,
      distanceRemainingKm: latest.distanceRemainingKm,
      progress: latest.progress,
      source: 'SIMULATED',
    },
    speedKmh: latest.speedKmh,
    eta,
    latestTemp: latest.rawTempC !== null ? latest.rawTempC : latest.effectiveTempC,
    latestHumidity: latest.humidityPct,
    tempValidity:
      timeline.validation.points[timeline.validation.points.length - 1]?.observation
        .validity ?? 'valid',
    consumedLife: latest.consumedLife,
    qualityIndex: latest.qualityIndex,
    riskLevel,
    remainingShelfLifeHours: forecast.remainingShelfLifeHours,
    arrivalQualityIndex: forecast.arrivalQualityIndex,
    arrivalConsumedLife: forecast.arrivalConsumedLife,
    lossProbability: forecast.lossProbability,
    dataCompleteness: timeline.validation.dataCompletenessPct,
    insufficientData: timeline.validation.insufficientData,
    activeEvents,
    topFactors,
    sourceMix: timeline.sourceMix,
    modelVersion: ASSUMPTIONS.modelVersion,
  };

  return { snapshot, forecast };
}
