import { ASSUMPTIONS } from '@/config/assumptions';
import { mulberry32, sampleLognormal, sampleNormal } from '@/lib/prng';
import {
  CommodityConfig,
  RiskLevel,
  SimEvent,
  UncertaintyRange,
} from '@/lib/types';

/**
 * Q10 time-temperature quality rate multiplier:
 *   r(T) = Q10 ^ ((T - Tref) / 10)
 * If T drops below the commodity's chill-injury threshold, multiply r by 1.5.
 */
export function rateMultiplier(
  tempC: number,
  commodity: CommodityConfig
): number {
  const base = Math.pow(commodity.q10, (tempC - commodity.tRefC) / 10);
  if (
    commodity.chillInjuryBelowC !== null &&
    tempC < commodity.chillInjuryBelowC
  ) {
    return base * 1.5;
  }
  return base;
}

/**
 * Fraction of total shelf life consumed during a single step of length dtHours at tempC.
 */
export function stepConsumedLife(
  tempC: number,
  dtHours: number,
  commodity: CommodityConfig
): number {
  const slRefHours = commodity.slRefDays * 24;
  return (rateMultiplier(tempC, commodity) * dtHours) / slRefHours;
}

/**
 * Quality Index on a 0-100 scale: QI = initialQuality * (1 - c).
 */
export function computeQualityIndex(
  initialQuality: number,
  consumedLife: number
): number {
  const clampedC = Math.max(0, Math.min(1, consumedLife));
  return Number(
    Math.max(0, Math.min(100, initialQuality * (1 - clampedC))).toFixed(2)
  );
}

/**
 * Remaining shelf life (hours) if held constantly at currentTempC.
 */
export function computeRemainingShelfLifeHours(
  consumedLife: number,
  currentTempC: number,
  commodity: CommodityConfig
): number {
  const remainingFraction = Math.max(0, 1 - consumedLife);
  const slRefHours = commodity.slRefDays * 24;
  const r = rateMultiplier(currentTempC, commodity);
  return Number(((remainingFraction * slRefHours) / r).toFixed(2));
}

export function classifyRiskBand(qualityIndex: number): RiskLevel {
  if (qualityIndex >= ASSUMPTIONS.riskBands.goodMinQi) return 'Good';
  if (qualityIndex >= ASSUMPTIONS.riskBands.watchMinQi) return 'Watch';
  if (qualityIndex >= ASSUMPTIONS.riskBands.atRiskMinQi) return 'At risk';
  return 'Critical';
}

export function isPastLossThreshold(consumedLife: number): boolean {
  return consumedLife >= ASSUMPTIONS.lossThresholdConsumedLife;
}

export function getBandPriceFactor(
  qualityIndex: number,
  consumedLife: number
): number {
  if (isPastLossThreshold(consumedLife)) {
    return ASSUMPTIONS.priceFactors.Loss;
  }
  const band = classifyRiskBand(qualityIndex);
  return ASSUMPTIONS.priceFactors[band];
}

export function percentile(sortedValues: number[], p: number): number {
  if (sortedValues.length === 0) return 0;
  const idx = (sortedValues.length - 1) * p;
  const low = Math.floor(idx);
  const high = Math.ceil(idx);
  if (low === high) return sortedValues[low];
  const frac = idx - low;
  return sortedValues[low] * (1 - frac) + sortedValues[high] * frac;
}

export function buildUncertaintyRange(values: number[]): UncertaintyRange {
  const sorted = [...values].sort((a, b) => a - b);
  return {
    p10: Number(percentile(sorted, 0.1).toFixed(2)),
    p50: Number(percentile(sorted, 0.5).toFixed(2)),
    p90: Number(percentile(sorted, 0.9).toFixed(2)),
  };
}

export interface MonteCarloForecastInput {
  seed: number;
  simTimeIso: string;
  initialQuality: number;
  currentConsumedLife: number;
  currentTempC: number;
  commodity: CommodityConfig;
  remainingTravelHours: number;
  ambientTempAtOffsetHours: (offsetHours: number) => number;
  activeAndFutureEvents: SimEvent[];
  dataCompletenessPct: number;
  hasLongGap: boolean;
  hasSuspectDrift: boolean;
  /** Optional storage hold segment before resuming final haul (used by Future Engine). */
  coldStorageSegment?: {
    detourHours: number;
    holdHours: number;
    storageSetpointC: number;
  };
  runs?: number;
  skipTrajectory?: boolean;
}

export interface MonteCarloForecastOutput {
  arrivalConsumedLife: UncertaintyRange;
  arrivalQualityIndex: UncertaintyRange;
  remainingShelfLifeHours: UncertaintyRange;
  lossProbability: number;
  trajectory: { simTime: string; p10: number; p50: number; p90: number }[];
  sensorBiasSigmaC: number;
}

/**
 * Runs 200 seeded Monte Carlo futures over inputs using the exact TTQ formula:
 * - sensor bias ~ N(0, sigma), sigma widened from 0.5°C up to 3.0°C as reliability drops
 * - ambient forecast error ~ N(0, 2.0°C)
 * - remaining travel time * lognormal(0, 0.15)
 * - ongoing refrigeration failure duration +/- 25%
 */
export function runMonteCarloForecast(
  input: MonteCarloForecastInput
): MonteCarloForecastOutput {
  const runs = input.runs ?? ASSUMPTIONS.monteCarloRuns;
  const rng = mulberry32(input.seed ^ 0x9e3779b9);

  // Sensor uncertainty widens smoothly from 0.5°C up to 3.0°C as completeness falls or gaps/drift exist.
  const reliabilityPenalty = ((100 - input.dataCompletenessPct) / 100) * 2.2;
  const gapPenalty = input.hasLongGap ? 0.6 : 0;
  const driftPenalty = input.hasSuspectDrift ? 0.4 : 0;
  const sensorBiasSigmaC = Math.min(
    3.0,
    Math.max(0.5, 0.5 + reliabilityPenalty + gapPenalty + driftPenalty)
  );

  const stepHours = ASSUMPTIONS.stepMinutes / 60;
  const stepMin = ASSUMPTIONS.stepMinutes;
  const truckAlpha = 1 - Math.exp(-stepMin / ASSUMPTIONS.truckTauMinutes);
  const storageAlpha = 1 - Math.exp(-stepMin / ASSUMPTIONS.storageTauMinutes);
  const collectTrajectory = !input.skipTrajectory;

  const arrivalConsumed: number[] = new Array(runs);
  const arrivalQi: number[] = new Array(runs);
  const arrivalRemainingHours: number[] = new Array(runs);
  let lossCount = 0;

  // Store sample trajectories at fixed 30-min forecast buckets for clean charting
  const baseTotalHours =
    Math.max(0.25, input.remainingTravelHours) +
    (input.coldStorageSegment
      ? input.coldStorageSegment.detourHours + input.coldStorageSegment.holdHours
      : 0);
  const bucketCount = collectTrajectory
    ? Math.max(2, Math.ceil((baseTotalHours * 60) / 30) + 1)
    : 0;
  const bucketQiSamples: number[][] = collectTrajectory
    ? Array.from({ length: bucketCount }, () => new Array(runs))
    : [];

  const simStartMs = new Date(input.simTimeIso).getTime();

  // Pre-parse event windows into numeric ms outside the hot Monte Carlo loop
  const coolingFailures = input.activeAndFutureEvents
    .filter((e) => e.type === 'refrigeration_failure')
    .map((e) => ({
      startMs: new Date(e.startSimTime).getTime(),
      durationMs: e.durationMinutes * 60_000,
    }));
  const heatWaves = input.activeAndFutureEvents
    .filter((e) => e.type === 'heat_wave')
    .map((e) => ({
      startMs: new Date(e.startSimTime).getTime(),
      endMs: new Date(e.startSimTime).getTime() + e.durationMinutes * 60_000,
      severity: e.severity,
    }));

  // Pre-sample base ambient curve along expected horizon
  const maxStepsUpper = Math.ceil((baseTotalHours * 2.5) / stepHours) + 4;
  const ambientCache = new Float64Array(maxStepsUpper);
  for (let s = 0; s < maxStepsUpper; s += 1) {
    ambientCache[s] = input.ambientTempAtOffsetHours(s * stepHours);
  }

  const hasCoolingFailures = coolingFailures.length > 0;
  const hasHeatWaves = heatWaves.length > 0;
  const slRefHours = input.commodity.slRefDays * 24;
  const detourH = input.coldStorageSegment?.detourHours ?? 0;
  const holdH = input.coldStorageSegment?.holdHours ?? 0;
  const hasColdStorage = Boolean(input.coldStorageSegment);
  const storageSetpointC =
    input.coldStorageSegment?.storageSetpointC ?? input.commodity.setpointC;

  for (let r = 0; r < runs; r += 1) {
    const sensorBiasC = sampleNormal(rng, 0, sensorBiasSigmaC);
    const ambientErrC = sampleNormal(rng, 0, 2.0);
    const travelTimeFactor = sampleLognormal(rng, 0, 0.15);
    const failureDurationFactor = 0.75 + rng() * 0.5; // +/- 25%

    const travelRunHours = Math.max(
      0.1,
      input.remainingTravelHours * travelTimeFactor
    );
    const totalRunHours = detourH + holdH + travelRunHours;
    const totalSteps = Math.max(1, Math.ceil(totalRunHours / stepHours));

    let tempC = input.currentTempC + sensorBiasC;
    let c = Math.max(0, Math.min(1, input.currentConsumedLife));

    let bucketIdx = 0;

    for (let step = 0; step <= totalSteps; step += 1) {
      const offsetHours = step * stepHours;
      const tMs = simStartMs + offsetHours * 3600_000;

      if (collectTrajectory && step % 6 === 0 && bucketIdx < bucketCount) {
        bucketQiSamples[bucketIdx][r] = computeQualityIndex(input.initialQuality, c);
        bucketIdx += 1;
      }

      if (step === totalSteps) break;

      const inColdStorage =
        hasColdStorage &&
        offsetHours >= detourH &&
        offsetHours < detourH + holdH;

      let isCoolingFailed = false;
      if (hasCoolingFailures) {
        for (let k = 0; k < coolingFailures.length; k += 1) {
          const ev = coolingFailures[k];
          if (tMs >= ev.startMs && tMs < ev.startMs + ev.durationMs * failureDurationFactor) {
            isCoolingFailed = true;
            break;
          }
        }
      }

      let heatWaveDelta = 0;
      if (hasHeatWaves) {
        for (let k = 0; k < heatWaves.length; k += 1) {
          const ev = heatWaves[k];
          if (tMs >= ev.startMs && tMs < ev.endMs) {
            heatWaveDelta += ev.severity;
          }
        }
      }

      const baseAmb =
        step < ambientCache.length
          ? ambientCache[step]
          : input.ambientTempAtOffsetHours(offsetHours);
      const ambientC = baseAmb + heatWaveDelta + ambientErrC;

      let targetC = input.commodity.setpointC;
      let alpha = truckAlpha;

      if (inColdStorage) {
        targetC = storageSetpointC;
        alpha = storageAlpha;
      } else if (isCoolingFailed) {
        targetC = ambientC;
      }

      tempC = tempC + (targetC - tempC) * alpha + sampleNormal(rng, 0, 0.12);
      c = Math.min(1, c + (rateMultiplier(tempC, input.commodity) * stepHours) / slRefHours);
    }

    const finalQi = computeQualityIndex(input.initialQuality, c);
    // Section 5: remaining shelf life at current temperature (perturbed by sensor uncertainty)
    const remAtCurrentTemp = computeRemainingShelfLifeHours(
      input.currentConsumedLife,
      input.currentTempC + sensorBiasC,
      input.commodity
    );

    arrivalConsumed[r] = c;
    arrivalQi[r] = finalQi;
    arrivalRemainingHours[r] = remAtCurrentTemp;
    if (c >= ASSUMPTIONS.lossThresholdConsumedLife) {
      lossCount += 1;
    }

    if (collectTrajectory && bucketIdx < bucketCount) {
      const lastVal = bucketIdx > 0 ? bucketQiSamples[bucketIdx - 1][r] : finalQi;
      for (let b = bucketIdx; b < bucketCount; b += 1) {
        bucketQiSamples[b][r] = lastVal;
      }
    }
  }

  const trajectory = collectTrajectory
    ? bucketQiSamples.map((samples, idx) => {
        samples.sort((a, b) => a - b);
        return {
          simTime: new Date(simStartMs + idx * 1_800_000).toISOString(),
          p10: Number(percentile(samples, 0.1).toFixed(1)),
          p50: Number(percentile(samples, 0.5).toFixed(1)),
          p90: Number(percentile(samples, 0.9).toFixed(1)),
        };
      })
    : [];

  return {
    arrivalConsumedLife: buildUncertaintyRange(arrivalConsumed),
    arrivalQualityIndex: buildUncertaintyRange(arrivalQi),
    remainingShelfLifeHours: buildUncertaintyRange(arrivalRemainingHours),
    lossProbability: Number((lossCount / runs).toFixed(3)),
    trajectory,
    sensorBiasSigmaC: Number(sensorBiasSigmaC.toFixed(2)),
  };
}
