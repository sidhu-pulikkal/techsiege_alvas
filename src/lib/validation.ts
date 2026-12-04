import { ASSUMPTIONS } from '@/config/assumptions';
import { DataSourceType, Observation, ValidityStatus } from '@/lib/types';

export interface RawTempReading {
  timestamp: string;
  value: number | null;
  sensorId: string;
  doorOpenActive?: boolean;
  reeferOn?: boolean;
}

export interface ValidatedTemperaturePoint {
  observation: Observation;
  /** Effective °C used by shelf-life integration (imputed via carry-forward for short gaps). */
  effectiveTempC: number;
  rawTempC: number | null;
}

export interface ValidationSummary {
  points: ValidatedTemperaturePoint[];
  dataCompletenessPct: number;
  maxGapMinutes: number;
  hasLongGap: boolean;
  hasSuspectDrift: boolean;
  insufficientData: boolean;
  statusMessage: string;
  validCount: number;
  estimatedCount: number;
  invalidCount: number;
  missingCount: number;
}

/**
 * Validates temperature telemetry for:
 * - duplicate / out-of-order timestamps
 * - physical range (-30°C to +60°C)
 * - jump rate between consecutive steps
 * - flat-line stalls (>= 6 identical values)
 * - slow drift suspicion
 * - short gaps (<= 3h): carry last valid reading forward, mark ESTIMATED, keep gapFlag
 * - long gaps (> 1h widens uncertainty; > 3h or completeness < 60% triggers human review)
 */
export function validateTemperatureObservations(
  shipmentId: string,
  rawReadings: RawTempReading[],
  fallbackTempC: number,
  stepMinutes = ASSUMPTIONS.stepMinutes
): ValidationSummary {
  const seenTimestamps = new Set<string>();
  let lastTimestampMs = -Infinity;
  let lastValidTempC = fallbackTempC;
  let consecutiveMissingOrInvalidSteps = 0;
  let maxGapSteps = 0;

  let flatlineStreak = 0;
  let prevRawRounded: number | null = null;
  let driftStreak = 0;

  let validCount = 0;
  let estimatedCount = 0;
  let invalidCount = 0;
  let missingCount = 0;
  let hasSuspectDrift = false;

  const shortGapMaxSteps = Math.floor(
    (ASSUMPTIONS.constraints.maxGapHoursBeforeHumanReview * 60) / stepMinutes
  );

  const points: ValidatedTemperaturePoint[] = [];

  for (const reading of rawReadings) {
    const tMs = new Date(reading.timestamp).getTime();
    let validity: ValidityStatus = 'valid';
    let sourceType: DataSourceType = 'SIMULATED';
    let gapFlag = false;
    let confidence = 0.95;
    let reason: string | undefined;

    if (Number.isNaN(tMs) || seenTimestamps.has(reading.timestamp) || tMs < lastTimestampMs) {
      validity = 'invalid';
      reason = 'Duplicate or out-of-order timestamp';
    } else if (reading.value === null || !Number.isFinite(reading.value)) {
      validity = 'missing';
      reason = 'Missing sensor packet';
    } else if (reading.value < -30 || reading.value > 60) {
      validity = 'invalid';
      reason = `Out of physical range (-30..60°C): ${reading.value.toFixed(1)}°C`;
    } else {
      const jump = Math.abs(reading.value - lastValidTempC);
      const maxJumpAllowed = reading.doorOpenActive ? 6.5 : 4.5;
      if (points.length > 0 && jump > maxJumpAllowed) {
        validity = 'invalid';
        reason = `Sudden outlier spike (Δ${jump.toFixed(1)}°C in ${stepMinutes}m)`;
      } else {
        const rounded = Math.round(reading.value * 100) / 100;
        if (prevRawRounded !== null && Math.abs(rounded - prevRawRounded) < 0.005) {
          flatlineStreak += 1;
        } else {
          flatlineStreak = 0;
        }
        prevRawRounded = rounded;

        if (flatlineStreak >= 5) {
          validity = 'suspect';
          confidence = 0.55;
          hasSuspectDrift = true;
          reason = 'Flat-line suspected (sensor value unchanging)';
        } else if (
          points.length > 0 &&
          jump > 2.8 &&
          !reading.doorOpenActive
        ) {
          validity = 'suspect';
          confidence = 0.65;
          reason = `Elevated step jump (${jump.toFixed(1)}°C)`;
        }

        // Detect slow monotonic upward drift even while reefer reports normal
        if (
          reading.reeferOn &&
          points.length > 0 &&
          reading.value > lastValidTempC + 0.04 &&
          reading.value < lastValidTempC + 0.5
        ) {
          driftStreak += 1;
          if (driftStreak >= 8 && validity === 'valid') {
            validity = 'suspect';
            confidence = 0.6;
            hasSuspectDrift = true;
            reason = 'Slow sensor calibration drift suspected';
          }
        } else {
          driftStreak = 0;
        }
      }
    }

    seenTimestamps.add(reading.timestamp);
    if (!Number.isNaN(tMs) && tMs > lastTimestampMs) {
      lastTimestampMs = tMs;
    }

    let effectiveTempC = lastValidTempC;
    let storedValue: number | null = reading.value;

    if (validity === 'valid' || validity === 'suspect') {
      effectiveTempC = reading.value as number;
      lastValidTempC = effectiveTempC;
      consecutiveMissingOrInvalidSteps = 0;
      validCount += 1;
    } else {
      if (validity === 'missing') {
        missingCount += 1;
      } else {
        invalidCount += 1;
      }
      consecutiveMissingOrInvalidSteps += 1;
      if (consecutiveMissingOrInvalidSteps > maxGapSteps) {
        maxGapSteps = consecutiveMissingOrInvalidSteps;
      }

      // Short gaps <= 3h: carry last valid reading forward, mark ESTIMATED, preserve gapFlag
      if (consecutiveMissingOrInvalidSteps <= shortGapMaxSteps) {
        sourceType = 'ESTIMATED';
        gapFlag = true;
        confidence = 0.5;
        effectiveTempC = lastValidTempC;
        storedValue = Number(lastValidTempC.toFixed(2));
        estimatedCount += 1;
      } else {
        gapFlag = true;
        confidence = 0.2;
        effectiveTempC = lastValidTempC;
      }
    }

    points.push({
      observation: {
        timestamp: reading.timestamp,
        shipmentId,
        variable: 'temperature',
        value: storedValue,
        unit: '°C',
        sourceType,
        sensorId: reading.sensorId,
        validity,
        confidence,
        gapFlag,
        reason,
      },
      effectiveTempC: Number(effectiveTempC.toFixed(2)),
      rawTempC: reading.value,
    });
  }

  const total = Math.max(1, rawReadings.length);
  const dataCompletenessPct = Number(((validCount / total) * 100).toFixed(1));
  const maxGapMinutes = maxGapSteps * stepMinutes;
  const hasLongGap = maxGapMinutes > 60;
  const insufficientData =
    dataCompletenessPct < ASSUMPTIONS.constraints.minDataCompletenessPct ||
    maxGapMinutes > ASSUMPTIONS.constraints.maxGapHoursBeforeHumanReview * 60;

  const statusMessage = insufficientData
    ? 'Insufficient data — human review required'
    : hasLongGap
      ? `Long gap detected (${maxGapMinutes} min) — prediction uncertainty widened`
      : hasSuspectDrift
        ? 'Suspect flat-line or drift detected — source down-weighted'
        : 'Telemetry reliability normal';

  return {
    points,
    dataCompletenessPct,
    maxGapMinutes,
    hasLongGap,
    hasSuspectDrift,
    insufficientData,
    statusMessage,
    validCount,
    estimatedCount,
    invalidCount,
    missingCount,
  };
}
