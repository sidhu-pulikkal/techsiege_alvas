import { ASSUMPTIONS } from '@/config/assumptions';
import { haversineKm } from '@/config/demoShipments';
import { sampleNormal } from '@/lib/prng';
import { FaultLevel, RouteData } from '@/lib/types';

export interface RoutePosition {
  lat: number;
  lon: number;
  headingDeg: number;
  distanceCoveredKm: number;
  distanceRemainingKm: number;
  progress: number;
}

export interface SensorStepInput {
  prevTempC: number;
  targetTempC: number;
  tauMinutes: number;
  stepMinutes: number;
  doorOpenBump: boolean;
  sensorDropoutActive: boolean;
  faultLevel: FaultLevel;
  stepIndex: number;
  rng: () => number;
}

export interface SensorReading {
  rawTempC: number | null;
  trueTempC: number;
  humidityPct: number | null;
  sourceType: 'SIMULATED';
}

/**
 * Abstraction boundary for telemetry and GPS position so real hardware
 * (MQTT / HTTP webhooks) can replace SimulatedSource without changing
 * twin, shelf-life, or decision modules.
 */
export interface SensorSource {
  readonly sourceId: string;
  readStep(input: SensorStepInput): SensorReading;
  readPosition(
    route: RouteData,
    distanceCoveredKm: number
  ): RoutePosition;
}

function computeBearingDeg(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const y = Math.sin(toRad(lon2 - lon1)) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.cos(toRad(lon2 - lon1));
  return Math.round((toDeg(Math.atan2(y, x)) + 360) % 360);
}

export class SimulatedSource implements SensorSource {
  readonly sourceId: string;
  private flatlineValue: number | null = null;
  private flatlineStepsLeft = 0;
  private driftOffsetC = 0;

  constructor(sensorId = 'sim-iot-v1') {
    this.sourceId = sensorId;
  }

  readStep(input: SensorStepInput): SensorReading {
    const {
      prevTempC,
      targetTempC,
      tauMinutes,
      stepMinutes,
      doorOpenBump,
      sensorDropoutActive,
      faultLevel,
      stepIndex,
      rng,
    } = input;

    // Physical cargo temperature ODE: T(t+dt) = T + (Ttarget - T)(1 - e^(-dt/tau)) + N(0, 0.15)
    const alpha = 1 - Math.exp(-stepMinutes / Math.max(1, tauMinutes));
    const doorDelta = doorOpenBump ? 3.0 : 0;
    const trueTempC = Number(
      (
        prevTempC +
        (targetTempC - prevTempC) * alpha +
        doorDelta +
        sampleNormal(rng, 0, 0.15)
      ).toFixed(2)
    );

    const humidityPct = Number(
      Math.min(98, Math.max(45, 86 + sampleNormal(rng, 0, 1.5))).toFixed(1)
    );

    if (sensorDropoutActive) {
      return {
        rawTempC: null,
        trueTempC,
        humidityPct: null,
        sourceType: 'SIMULATED',
      };
    }

    // Apply optional synthetic sensor faults (Off / Low / High)
    let reportedTemp: number | null = trueTempC;
    if (faultLevel !== 'Off' && stepIndex > 2) {
      const gapProb = faultLevel === 'High' ? 0.16 : 0.05;
      const spikeProb = faultLevel === 'High' ? 0.08 : 0.02;
      const flatStartProb = faultLevel === 'High' ? 0.05 : 0.015;

      const roll = rng();
      if (this.flatlineStepsLeft > 0 && this.flatlineValue !== null) {
        reportedTemp = this.flatlineValue;
        this.flatlineStepsLeft -= 1;
      } else if (roll < gapProb) {
        reportedTemp = null;
      } else if (roll < gapProb + spikeProb) {
        // Outlier spike outside normal step rate
        const spikeSign = rng() > 0.35 ? 1 : -1;
        reportedTemp = Number(
          (trueTempC + spikeSign * (12 + rng() * 25)).toFixed(2)
        );
      } else if (roll < gapProb + spikeProb + flatStartProb) {
        this.flatlineValue = Number(trueTempC.toFixed(2));
        this.flatlineStepsLeft = faultLevel === 'High' ? 8 : 6;
        reportedTemp = this.flatlineValue;
      } else if (faultLevel === 'High') {
        // Slow positive drift
        this.driftOffsetC = Math.min(4.5, this.driftOffsetC + 0.06);
        reportedTemp = Number((trueTempC + this.driftOffsetC).toFixed(2));
      } else {
        this.driftOffsetC = Math.min(2.0, this.driftOffsetC + 0.02);
        reportedTemp = Number((trueTempC + this.driftOffsetC).toFixed(2));
      }
    }

    return {
      rawTempC: reportedTemp,
      trueTempC,
      humidityPct,
      sourceType: 'SIMULATED',
    };
  }

  readPosition(route: RouteData, distanceCoveredKm: number): RoutePosition {
    const coords = route.coordinates;
    if (coords.length === 0) {
      return {
        lat: 0,
        lon: 0,
        headingDeg: 0,
        distanceCoveredKm: 0,
        distanceRemainingKm: route.distanceKm,
        progress: 0,
      };
    }
    if (coords.length === 1) {
      return {
        lat: coords[0][0],
        lon: coords[0][1],
        headingDeg: 0,
        distanceCoveredKm: 0,
        distanceRemainingKm: route.distanceKm,
        progress: 1,
      };
    }

    const totalKm = Math.max(0.1, route.distanceKm);
    const clampedDist = Math.max(0, Math.min(totalKm, distanceCoveredKm));
    const progress = clampedDist / totalKm;

    // Build segment cumulative lengths along polyline
    const segLengths: number[] = [];
    let rawPolyKm = 0;
    for (let i = 0; i < coords.length - 1; i += 1) {
      const len = haversineKm(
        { lat: coords[i][0], lon: coords[i][1] },
        { lat: coords[i + 1][0], lon: coords[i + 1][1] }
      );
      segLengths.push(len);
      rawPolyKm += len;
    }

    if (rawPolyKm <= 0) {
      return {
        lat: coords[0][0],
        lon: coords[0][1],
        headingDeg: 0,
        distanceCoveredKm: clampedDist,
        distanceRemainingKm: Number((totalKm - clampedDist).toFixed(2)),
        progress,
      };
    }

    const targetPolyDist = progress * rawPolyKm;
    let accum = 0;
    for (let i = 0; i < segLengths.length; i += 1) {
      const segLen = segLengths[i];
      if (accum + segLen >= targetPolyDist || i === segLengths.length - 1) {
        const frac = segLen > 0 ? (targetPolyDist - accum) / segLen : 0;
        const clampedFrac = Math.max(0, Math.min(1, frac));
        const lat =
          coords[i][0] + (coords[i + 1][0] - coords[i][0]) * clampedFrac;
        const lon =
          coords[i][1] + (coords[i + 1][1] - coords[i][1]) * clampedFrac;
        const headingDeg = computeBearingDeg(
          coords[i][0],
          coords[i][1],
          coords[i + 1][0],
          coords[i + 1][1]
        );
        return {
          lat: Number(lat.toFixed(5)),
          lon: Number(lon.toFixed(5)),
          headingDeg,
          distanceCoveredKm: Number(clampedDist.toFixed(2)),
          distanceRemainingKm: Number((totalKm - clampedDist).toFixed(2)),
          progress: Number(progress.toFixed(4)),
        };
      }
      accum += segLen;
    }

    const last = coords[coords.length - 1];
    return {
      lat: last[0],
      lon: last[1],
      headingDeg: 0,
      distanceCoveredKm: totalKm,
      distanceRemainingKm: 0,
      progress: 1,
    };
  }
}

export const DEFAULT_STEP_HOURS = ASSUMPTIONS.stepMinutes / 60;
