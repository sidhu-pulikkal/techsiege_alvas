import { ASSUMPTIONS } from '@/config/assumptions';
import { COMMODITIES } from '@/config/commodities';
import { mulberry32 } from '@/lib/prng';
import { SimulatedSource } from '@/lib/sensorSource';
import { computeQualityIndex, stepConsumedLife } from '@/lib/shelfLife';
import { diffMinutes } from '@/lib/time';
import {
  DataSourceType,
  FaultLevel,
  Observation,
  Shipment,
  SimEvent,
  SourceMix,
} from '@/lib/types';
import {
  RawTempReading,
  ValidationSummary,
  validateTemperatureObservations,
} from '@/lib/validation';
import { CorridorWeatherData, getBlendedAmbientTempAtMs } from '@/lib/weather';

export interface SimulationStep {
  stepIndex: number;
  simTime: string;
  lat: number;
  lon: number;
  headingDeg: number;
  speedKmh: number;
  distanceCoveredKm: number;
  distanceRemainingKm: number;
  progress: number;
  ambientTempC: number;
  ambientSource: DataSourceType;
  trueTempC: number;
  rawTempC: number | null;
  effectiveTempC: number;
  tempSource: DataSourceType;
  humidityPct: number | null;
  consumedLife: number;
  qualityIndex: number;
  reeferOn: boolean;
  doorOpen: boolean;
  delayed: boolean;
  activeEventIds: string[];
}

export interface SimulationTimeline {
  shipmentId: string;
  seed: number;
  untilSimTime: string;
  steps: SimulationStep[];
  validation: ValidationSummary;
  observations: Observation[];
  sourceMix: SourceMix;
  trailCoordinates: [number, number][];
  stats: {
    hoursAboveSetpoint: number;
    hoursReeferFailed: number;
    delayMinutes: number;
    heatWaveHours: number;
    peakCargoTempC: number;
    peakAmbientTempC: number;
  };
}

export interface SimulateOptions {
  faultLevel?: FaultLevel;
  weatherData?: CorridorWeatherData;
  /** Optional hold-in-storage window used by counterfactual/Future Engine trajectories. */
  coldStorageHold?: {
    startSimTime: string;
    detourMinutes: number;
    holdHours: number;
    storageSetpointC: number;
  };
}

/**
 * Pure deterministic event-sourced shipment simulator.
 * Identical shipment config + seed + events + untilSimTime always produce identical output.
 */
export function simulate(
  shipment: Shipment,
  seed: number,
  events: SimEvent[],
  untilSimTime: string,
  options: SimulateOptions = {}
): SimulationTimeline {
  const stepMinutes = ASSUMPTIONS.stepMinutes;
  const stepHours = stepMinutes / 60;
  const commodity = COMMODITIES[shipment.commodityId];
  const faultLevel = options.faultLevel ?? 'Off';

  const rng = mulberry32(seed);
  const sensorSource = new SimulatedSource(`sim-iot-${shipment.id}`);

  const totalMinutes = Math.max(
    0,
    diffMinutes(untilSimTime, shipment.plannedDeparture)
  );
  const stepCount = Math.floor(totalMinutes / stepMinutes);

  const rawTempReadings: RawTempReading[] = [];
  const tempPreRecords: {
    stepIndex: number;
    simTime: string;
    lat: number;
    lon: number;
    headingDeg: number;
    speedKmh: number;
    distanceCoveredKm: number;
    distanceRemainingKm: number;
    progress: number;
    ambientTempC: number;
    ambientSource: DataSourceType;
    trueTempC: number;
    rawTempC: number | null;
    humidityPct: number | null;
    reeferOn: boolean;
    doorOpen: boolean;
    delayed: boolean;
    activeEventIds: string[];
  }[] = [];

  let distanceCoveredKm = 0;
  let currentTrueTempC = commodity.setpointC;
  const doorBumpedEvents = new Set<string>();

  let hoursReeferFailed = 0;
  let delayMinutes = 0;
  let heatWaveHours = 0;
  let peakAmbientTempC = -Infinity;

  const departureMs = new Date(shipment.plannedDeparture).getTime();
  const stepMs = stepMinutes * 60_000;
  const parsedEvents = events.map((ev) => {
    const startMs = new Date(ev.startSimTime).getTime();
    return {
      ev,
      startMs,
      endMs: startMs + ev.durationMinutes * 60_000,
    };
  });
  const csStartMs = options.coldStorageHold
    ? new Date(options.coldStorageHold.startSimTime).getTime()
    : 0;
  const detourEndMs = options.coldStorageHold
    ? csStartMs + options.coldStorageHold.detourMinutes * 60_000
    : 0;
  const holdEndMs = options.coldStorageHold
    ? detourEndMs + options.coldStorageHold.holdHours * 3600_000
    : 0;

  let prevPos = sensorSource.readPosition(shipment.route, 0);

  for (let i = 0; i <= stepCount; i += 1) {
    const tMs = departureMs + i * stepMs;
    const simTime = new Date(tMs).toISOString();

    let isCoolingFailed = false;
    let isDelayed = false;
    let isDoorOpen = false;
    let isSensorDropout = false;
    let heatWaveDelta = 0;
    const activeEventIds: string[] = [];
    let doorOpenBump = false;

    for (let k = 0; k < parsedEvents.length; k += 1) {
      const pe = parsedEvents[k];
      if (tMs >= pe.startMs && tMs < pe.endMs) {
        const ev = pe.ev;
        activeEventIds.push(ev.id);
        if (ev.type === 'refrigeration_failure') isCoolingFailed = true;
        else if (ev.type === 'transport_delay') isDelayed = true;
        else if (ev.type === 'door_open') {
          isDoorOpen = true;
          if (!doorBumpedEvents.has(ev.id)) {
            doorBumpedEvents.add(ev.id);
            doorOpenBump = true;
          }
        } else if (ev.type === 'sensor_dropout') isSensorDropout = true;
        else if (ev.type === 'heat_wave') heatWaveDelta += ev.severity;
      }
    }

    // Check cold storage hold window if present
    let inColdStorage = false;
    let inDetour = false;
    let storageSetpoint = commodity.setpointC;
    if (options.coldStorageHold) {
      if (tMs >= csStartMs && tMs < detourEndMs) {
        inDetour = true;
      } else if (tMs >= detourEndMs && tMs < holdEndMs) {
        inColdStorage = true;
        storageSetpoint = options.coldStorageHold.storageSetpointC;
      }
    }

    const posBefore = prevPos;

    const ambientInfo = getBlendedAmbientTempAtMs(
      tMs,
      posBefore.progress,
      options.weatherData
    );
    const ambientTempC = Number((ambientInfo.tempC + heatWaveDelta).toFixed(2));
    if (ambientTempC > peakAmbientTempC) peakAmbientTempC = ambientTempC;

    let speedKmh = 0;
    let moved = false;
    if (
      i > 0 &&
      !isDelayed &&
      !inColdStorage &&
      !inDetour &&
      distanceCoveredKm < shipment.route.distanceKm
    ) {
      speedKmh = shipment.route.avgSpeedKmh;
      distanceCoveredKm = Math.min(
        shipment.route.distanceKm,
        distanceCoveredKm + speedKmh * stepHours
      );
      moved = true;
    }

    const pos = moved
      ? sensorSource.readPosition(shipment.route, distanceCoveredKm)
      : prevPos;
    prevPos = pos;

    if (i > 0) {
      if (isCoolingFailed && !inColdStorage) hoursReeferFailed += stepHours;
      if (isDelayed) delayMinutes += stepMinutes;
      if (heatWaveDelta > 0) heatWaveHours += stepHours;
    }

    const targetTempC = inColdStorage
      ? storageSetpoint
      : isCoolingFailed
        ? ambientTempC
        : commodity.setpointC;
    const tauMinutes = inColdStorage
      ? ASSUMPTIONS.storageTauMinutes
      : ASSUMPTIONS.truckTauMinutes;

    const reading =
      i === 0
        ? {
            rawTempC: Number(commodity.setpointC.toFixed(2)),
            trueTempC: commodity.setpointC,
            humidityPct: 86,
            sourceType: 'SIMULATED' as const,
          }
        : sensorSource.readStep({
            prevTempC: currentTrueTempC,
            targetTempC,
            tauMinutes,
            stepMinutes,
            doorOpenBump,
            sensorDropoutActive: isSensorDropout,
            faultLevel,
            stepIndex: i,
            rng,
          });

    currentTrueTempC = reading.trueTempC;

    rawTempReadings.push({
      timestamp: simTime,
      value: reading.rawTempC,
      sensorId: sensorSource.sourceId,
      doorOpenActive: isDoorOpen,
      reeferOn: !isCoolingFailed,
    });

    tempPreRecords.push({
      stepIndex: i,
      simTime,
      lat: pos.lat,
      lon: pos.lon,
      headingDeg: pos.headingDeg,
      speedKmh:
        pos.progress >= 1 || isDelayed || inColdStorage ? 0 : shipment.route.avgSpeedKmh,
      distanceCoveredKm: pos.distanceCoveredKm,
      distanceRemainingKm: pos.distanceRemainingKm,
      progress: pos.progress,
      ambientTempC,
      ambientSource: ambientInfo.source,
      trueTempC: reading.trueTempC,
      rawTempC: reading.rawTempC,
      humidityPct: reading.humidityPct,
      reeferOn: !isCoolingFailed || inColdStorage,
      doorOpen: isDoorOpen,
      delayed: isDelayed,
      activeEventIds,
    });
  }

  // Validate raw temperature stream & impute short gaps
  const validation = validateTemperatureObservations(
    shipment.id,
    rawTempReadings,
    commodity.setpointC,
    stepMinutes
  );

  // Integrate shelf-life loss over validated/imputed temperatures
  let consumedLife = 0;
  let hoursAboveSetpoint = 0;
  let peakCargoTempC = -Infinity;

  const steps: SimulationStep[] = tempPreRecords.map((rec, idx) => {
    const valPoint = validation.points[idx];
    const effectiveTempC = valPoint.effectiveTempC;

    if (idx > 0) {
      consumedLife = Math.min(
        1,
        consumedLife + stepConsumedLife(effectiveTempC, stepHours, commodity)
      );
      if (effectiveTempC > commodity.setpointC + 1.0) {
        hoursAboveSetpoint += stepHours;
      }
    }
    if (effectiveTempC > peakCargoTempC) peakCargoTempC = effectiveTempC;

    const qualityIndex = computeQualityIndex(
      shipment.initialQuality,
      consumedLife
    );

    return {
      stepIndex: rec.stepIndex,
      simTime: rec.simTime,
      lat: rec.lat,
      lon: rec.lon,
      headingDeg: rec.headingDeg,
      speedKmh: rec.speedKmh,
      distanceCoveredKm: rec.distanceCoveredKm,
      distanceRemainingKm: rec.distanceRemainingKm,
      progress: rec.progress,
      ambientTempC: rec.ambientTempC,
      ambientSource: rec.ambientSource,
      trueTempC: rec.trueTempC,
      rawTempC: rec.rawTempC,
      effectiveTempC,
      tempSource: valPoint.observation.sourceType,
      humidityPct: rec.humidityPct,
      consumedLife: Number(consumedLife.toFixed(4)),
      qualityIndex,
      reeferOn: rec.reeferOn,
      doorOpen: rec.doorOpen,
      delayed: rec.delayed,
      activeEventIds: rec.activeEventIds,
    };
  });

  // Compute source mix percentages across telemetry + weather signals
  const totalTemp = Math.max(1, validation.points.length);
  const simTempCount = validation.points.filter(
    (p) => p.observation.sourceType === 'SIMULATED'
  ).length;
  const estTempCount = validation.points.filter(
    (p) => p.observation.sourceType === 'ESTIMATED'
  ).length;
  const liveAmbientCount = steps.filter((s) => s.ambientSource === 'LIVE_API').length;
  const fallbackAmbientCount = steps.length - liveAmbientCount;

  const totalSignals = totalTemp + steps.length;
  const simulatedPct = Math.round((simTempCount / totalSignals) * 100);
  const estimatedPct = Math.round((estTempCount / totalSignals) * 100);
  const liveApiPct = Math.round((liveAmbientCount / totalSignals) * 100);
  const fallbackPct = Math.max(0, 100 - simulatedPct - estimatedPct - liveApiPct);
  void fallbackAmbientCount;

  const trailCoordinates: [number, number][] = steps.map((s) => [s.lat, s.lon]);

  return {
    shipmentId: shipment.id,
    seed,
    untilSimTime,
    steps,
    validation,
    observations: validation.points.map((p) => p.observation),
    sourceMix: {
      simulatedPct,
      estimatedPct,
      liveApiPct,
      fallbackPct,
    },
    trailCoordinates,
    stats: {
      hoursAboveSetpoint: Number(hoursAboveSetpoint.toFixed(2)),
      hoursReeferFailed: Number(hoursReeferFailed.toFixed(2)),
      delayMinutes,
      heatWaveHours: Number(heatWaveHours.toFixed(2)),
      peakCargoTempC: Number(
        (peakCargoTempC === -Infinity ? commodity.setpointC : peakCargoTempC).toFixed(1)
      ),
      peakAmbientTempC: Number(
        (peakAmbientTempC === -Infinity ? 30 : peakAmbientTempC).toFixed(1)
      ),
    },
  };
}
