import { describe, expect, it } from 'vitest';
import { COMMODITIES } from '@/config/commodities';
import { DEMO_SHIPMENTS } from '@/config/demoShipments';
import {
  classifyRiskBand,
  computeQualityIndex,
  isPastLossThreshold,
  rateMultiplier,
  runMonteCarloForecast,
  stepConsumedLife,
} from '@/lib/shelfLife';
import { simulate } from '@/lib/simulator';
import { addMinutesISO } from '@/lib/time';
import { validateTemperatureObservations } from '@/lib/validation';

describe('Shelf-life TTQ formula', () => {
  it('computes r(T)=1 at Tref and r(T)=Q10 at Tref+10', () => {
    const tomato = COMMODITIES.tomato; // Tref=12, Q10=2.2, chillInjuryBelow=8
    expect(rateMultiplier(tomato.tRefC, tomato)).toBeCloseTo(1, 6);
    expect(rateMultiplier(tomato.tRefC + 10, tomato)).toBeCloseTo(
      tomato.q10,
      6
    );
  });

  it('applies 1.5x chill-injury penalty below chillInjuryBelowC', () => {
    const tomato = COMMODITIES.tomato; // chillInjuryBelow=8
    const tBelow = 6;
    const expectedWithoutChill = Math.pow(
      tomato.q10,
      (tBelow - tomato.tRefC) / 10
    );
    expect(rateMultiplier(tBelow, tomato)).toBeCloseTo(
      expectedWithoutChill * 1.5,
      6
    );

    const leafy = COMMODITIES.leafy_greens; // chillInjuryBelow=null
    const leafyExpected = Math.pow(leafy.q10, (-1 - leafy.tRefC) / 10);
    expect(rateMultiplier(-1, leafy)).toBeCloseTo(leafyExpected, 6);
  });

  it('integrates consumed life, quality index, bands, and 0.90 loss threshold', () => {
    const tomato = COMMODITIES.tomato; // SLref = 14 days = 336 hours
    const dc = stepConsumedLife(12, 24, tomato);
    expect(dc).toBeCloseTo(24 / (14 * 24), 6);
    expect(computeQualityIndex(100, 0.25)).toBeCloseTo(75, 4);

    expect(classifyRiskBand(75)).toBe('Good');
    expect(classifyRiskBand(60)).toBe('Watch');
    expect(classifyRiskBand(40)).toBe('At risk');
    expect(classifyRiskBand(20)).toBe('Critical');
    expect(isPastLossThreshold(0.89)).toBe(false);
    expect(isPastLossThreshold(0.9)).toBe(true);
  });
});

describe('Deterministic Virtual IoT Simulator & Monte Carlo', () => {
  it('produces identical outputs for the same seed and events', () => {
    const hero = DEMO_SHIPMENTS[0];
    const until = addMinutesISO(hero.plannedDeparture, 120);
    const run1 = simulate(hero, hero.seed, [], until);
    const run2 = simulate(hero, hero.seed, [], until);

    expect(run1.steps.length).toBe(run2.steps.length);
    expect(run1.steps[run1.steps.length - 1]).toEqual(
      run2.steps[run2.steps.length - 1]
    );
  });

  it('climbs temperature and increases loss probability on refrigeration failure', () => {
    const hero = DEMO_SHIPMENTS[0];
    const eventTime = addMinutesISO(hero.plannedDeparture, 60);
    const until = addMinutesISO(hero.plannedDeparture, 240);

    const normalTl = simulate(hero, hero.seed, [], until);
    const failedTl = simulate(
      hero,
      hero.seed,
      [
        {
          id: 'ev-fail-1',
          type: 'refrigeration_failure',
          startSimTime: eventTime,
          durationMinutes: 180,
          severity: 1,
          source: 'SIMULATED',
          label: 'Test cooling failure',
        },
      ],
      until
    );

    const lastNormal = normalTl.steps[normalTl.steps.length - 1];
    const lastFailed = failedTl.steps[failedTl.steps.length - 1];

    expect(lastFailed.effectiveTempC).toBeGreaterThan(lastNormal.effectiveTempC + 5);
    expect(lastFailed.consumedLife).toBeGreaterThan(lastNormal.consumedLife);

    const mcNormal = runMonteCarloForecast({
      seed: hero.seed,
      simTimeIso: until,
      initialQuality: hero.initialQuality,
      currentConsumedLife: lastNormal.consumedLife,
      currentTempC: lastNormal.effectiveTempC,
      commodity: COMMODITIES[hero.commodityId],
      remainingTravelHours: 4,
      ambientTempAtOffsetHours: () => 34,
      activeAndFutureEvents: [],
      dataCompletenessPct: 100,
      hasLongGap: false,
      hasSuspectDrift: false,
    });

    const mcFailed = runMonteCarloForecast({
      seed: hero.seed,
      simTimeIso: until,
      initialQuality: hero.initialQuality,
      currentConsumedLife: lastFailed.consumedLife,
      currentTempC: lastFailed.effectiveTempC,
      commodity: COMMODITIES[hero.commodityId],
      remainingTravelHours: 4,
      ambientTempAtOffsetHours: () => 34,
      activeAndFutureEvents: [
        {
          id: 'ev-fail-1',
          type: 'refrigeration_failure',
          startSimTime: eventTime,
          durationMinutes: 360,
          severity: 1,
          source: 'SIMULATED',
          label: 'Ongoing cooling failure',
        },
      ],
      dataCompletenessPct: 100,
      hasLongGap: false,
      hasSuspectDrift: false,
    });

    expect(mcFailed.arrivalConsumedLife.p50).toBeGreaterThan(
      mcNormal.arrivalConsumedLife.p50
    );
  });
});

describe('Telemetry validation & gap handling', () => {
  it('carries short gaps forward as ESTIMATED and flags insufficient data for >3h gap', () => {
    const start = '2026-12-04T04:30:00.000Z';
    const readings = Array.from({ length: 10 }, (_, idx) => ({
      timestamp: addMinutesISO(start, idx * 5),
      value: idx === 4 || idx === 5 ? null : 12.1,
      sensorId: 'test-sensor',
    }));

    const shortSummary = validateTemperatureObservations(
      'CG-TEST-1',
      readings,
      12,
      5
    );
    expect(shortSummary.estimatedCount).toBe(2);
    expect(shortSummary.points[4].observation.sourceType).toBe('ESTIMATED');
    expect(shortSummary.points[4].observation.gapFlag).toBe(true);
    expect(shortSummary.insufficientData).toBe(false);

    // 40 consecutive missing steps = 200 min (> 3 hours) -> insufficientData
    const longGapReadings = Array.from({ length: 45 }, (_, idx) => ({
      timestamp: addMinutesISO(start, idx * 5),
      value: idx >= 3 && idx <= 42 ? null : 12.0,
      sensorId: 'test-sensor',
    }));
    const longSummary = validateTemperatureObservations(
      'CG-TEST-2',
      longGapReadings,
      12,
      5
    );
    expect(longSummary.insufficientData).toBe(true);
    expect(longSummary.statusMessage).toContain('Insufficient data');
  });
});
