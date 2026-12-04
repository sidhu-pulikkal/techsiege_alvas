import { describe, expect, it } from 'vitest';
import { ASSUMPTIONS } from '@/config/assumptions';
import { DEMO_INITIAL_SIM_TIME_ISO, DEMO_SHIPMENTS } from '@/config/demoShipments';
import {
  computeEarlyInterventionWindow,
  evaluateScenarios,
  runCounterfactualBranch,
} from '@/lib/futureEngine';
import { resolveShipmentMarkets } from '@/lib/markets';
import { simulate } from '@/lib/simulator';
import { buildTwinSnapshot } from '@/lib/twin';

describe('Food Future Engine scenarios & hard constraints', () => {
  it('produces identical scenario results across repeated runs (deterministic)', () => {
    const hero = DEMO_SHIPMENTS[0];
    const timeline = simulate(
      hero,
      hero.seed,
      hero.events,
      DEMO_INITIAL_SIM_TIME_ISO
    );
    const snapshot = buildTwinSnapshot(hero, timeline);
    const markets = resolveShipmentMarkets(hero);

    const input = {
      shipment: hero,
      timeline,
      snapshot,
      primaryMarket: markets.primaryMarket,
      alternativeMarkets: markets.alternativeMarkets,
      params: { ...ASSUMPTIONS.defaultScenarioParams },
    };

    const run1 = evaluateScenarios(input);
    const run2 = evaluateScenarios(input);

    expect(run1).toHaveLength(5);
    expect(run1).toEqual(run2);
  });

  it('blocks Cold Storage below chill-injury limit and blocks Rescue without safety inspection', () => {
    const hero = DEMO_SHIPMENTS[0]; // Tomato: chillInjuryBelow = 8°C
    const timeline = simulate(
      hero,
      hero.seed,
      hero.events,
      DEMO_INITIAL_SIM_TIME_ISO
    );
    const snapshot = buildTwinSnapshot(hero, timeline);
    const markets = resolveShipmentMarkets(hero);

    const blockedRun = evaluateScenarios({
      shipment: hero,
      timeline,
      snapshot,
      primaryMarket: markets.primaryMarket,
      alternativeMarkets: markets.alternativeMarkets,
      params: {
        ...ASSUMPTIONS.defaultScenarioParams,
        coldStorageSetpointC: 5, // < 8°C chill injury!
        rescueSafetyInspected: false,
      },
    });

    const scC = blockedRun.find((s) => s.id === 'C')!;
    const scE = blockedRun.find((s) => s.id === 'E')!;
    expect(scC.feasible).toBe(false);
    expect(scC.blockReasons.some((r) => r.includes('chill-injury'))).toBe(true);
    expect(scE.feasible).toBe(false);
    expect(scE.blockReasons.some((r) => r.includes('Safety inspection'))).toBe(
      true
    );

    const unblockedRun = evaluateScenarios({
      shipment: hero,
      timeline,
      snapshot,
      primaryMarket: markets.primaryMarket,
      alternativeMarkets: markets.alternativeMarkets,
      params: {
        ...ASSUMPTIONS.defaultScenarioParams,
        coldStorageSetpointC: 12,
        rescueSafetyInspected: true,
      },
    });

    expect(unblockedRun.find((s) => s.id === 'C')!.feasible).toBe(true);
    expect(unblockedRun.find((s) => s.id === 'E')!.feasible).toBe(true);
  });

  it('computes Early Intervention Window and Time Machine counterfactual disclaimer', () => {
    const hero = DEMO_SHIPMENTS[0];
    const timeline = simulate(
      hero,
      hero.seed,
      hero.events,
      DEMO_INITIAL_SIM_TIME_ISO
    );
    const snapshot = buildTwinSnapshot(hero, timeline);
    const markets = resolveShipmentMarkets(hero);

    const windowRes = computeEarlyInterventionWindow({
      shipment: hero,
      timeline,
      snapshot,
      primaryMarket: markets.primaryMarket,
      alternativeMarkets: markets.alternativeMarkets,
      params: { ...ASSUMPTIONS.defaultScenarioParams },
    });

    expect(windowRes.checks.length).toBeGreaterThan(0);
    expect(windowRes.label).toContain('Scenario');

    const branchRes = runCounterfactualBranch({
      shipment: hero,
      branchSimTime: hero.plannedDeparture,
      currentSimTime: DEMO_INITIAL_SIM_TIME_ISO,
      actionId: 'B',
      params: { ...ASSUMPTIONS.defaultScenarioParams },
      primaryMarket: markets.primaryMarket,
      alternativeMarkets: markets.alternativeMarkets,
    });

    expect(branchRes.disclaimer).toBe(
      'COUNTERFACTUAL SIMULATION — not proof of what would have happened.'
    );
    expect(branchRes.counterfactualResult.qiTrajectory.length).toBeGreaterThan(1);
  });
});
