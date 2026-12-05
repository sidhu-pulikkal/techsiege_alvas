import { describe, expect, it } from 'vitest';
import { ASSUMPTIONS } from '@/config/assumptions';
import { DEMO_INITIAL_SIM_TIME_ISO, DEMO_SHIPMENTS } from '@/config/demoShipments';
import { runAgentNegotiation } from '@/lib/agents';
import { evaluateScenarios } from '@/lib/futureEngine';
import { resolveShipmentMarkets } from '@/lib/markets';
import { normalizeWeights, rankScenarios } from '@/lib/optimiser';
import { simulate } from '@/lib/simulator';
import { buildTwinSnapshot } from '@/lib/twin';

describe('Optimiser & Deterministic Multi-Agent Negotiation', () => {
  it('excludes blocked scenarios from ranking and preserves block reasons', () => {
    const hero = DEMO_SHIPMENTS[0];
    const timeline = simulate(
      hero,
      hero.seed,
      hero.events,
      DEMO_INITIAL_SIM_TIME_ISO
    );
    const snapshot = buildTwinSnapshot(hero, timeline);
    const markets = resolveShipmentMarkets(hero);

    const scenarios = evaluateScenarios({
      shipment: hero,
      timeline,
      snapshot,
      primaryMarket: markets.primaryMarket,
      alternativeMarkets: markets.alternativeMarkets,
      params: {
        ...ASSUMPTIONS.defaultScenarioParams,
        coldStorageSetpointC: 4, // Violates Tomato <8°C chill-injury constraint
        rescueSafetyInspected: false, // Violates Rescue safety inspection constraint
      },
    });

    const out = rankScenarios(scenarios, ASSUMPTIONS.defaultWeights);
    expect(out.blocked.map((b) => b.id)).toContain('C');
    expect(out.blocked.map((b) => b.id)).toContain('E');
    expect(out.ranked.some((r) => r.scenario.id === 'C' || r.scenario.id === 'E')).toBe(false);
    expect(out.whyFirst).toContain('ranked #1');
  });

  it('re-ranks scenarios dynamically when objective weights change', () => {
    const hero = DEMO_SHIPMENTS[0];
    const timeline = simulate(
      hero,
      hero.seed,
      hero.events,
      DEMO_INITIAL_SIM_TIME_ISO
    );
    const snapshot = buildTwinSnapshot(hero, timeline);
    const markets = resolveShipmentMarkets(hero);

    const scenarios = evaluateScenarios({
      shipment: hero,
      timeline,
      snapshot,
      primaryMarket: markets.primaryMarket,
      alternativeMarkets: markets.alternativeMarkets,
      params: {
        ...ASSUMPTIONS.defaultScenarioParams,
        rescueSafetyInspected: true,
      },
    });

    const norm = normalizeWeights({ quality: 2, economic: 2, energy: 0, social: 0 });
    expect(norm.quality).toBeCloseTo(0.5, 4);
    expect(norm.economic).toBeCloseTo(0.5, 4);

    const socialFocus = rankScenarios(scenarios, {
      quality: 0,
      economic: 0,
      energy: 0,
      social: 1,
    });
    expect(socialFocus.ranked[0].scenario.id).toBe('E');

    const econFocus = rankScenarios(scenarios, {
      quality: 0,
      economic: 1,
      energy: 0,
      social: 0,
    });
    expect(econFocus.ranked[0].scenario.id).not.toBe('E');
    expect(econFocus.ranked[0].scenario.id).toBe('A');

    const qualityFocus = rankScenarios(scenarios, {
      quality: 1,
      economic: 0,
      energy: 0,
      social: 0,
    });
    expect(qualityFocus.ranked[0].scenario.id).toBe('B');
    expect(qualityFocus.ranked[0].scenario.id).not.toBe(econFocus.ranked[0].scenario.id);
  });

  it('runs 2 deterministic negotiation rounds and keeps disagreements visible', () => {
    const hero = DEMO_SHIPMENTS[0];
    const timeline = simulate(
      hero,
      hero.seed,
      hero.events,
      DEMO_INITIAL_SIM_TIME_ISO
    );
    const snapshot = buildTwinSnapshot(hero, timeline);
    const markets = resolveShipmentMarkets(hero);

    const scenarios = evaluateScenarios({
      shipment: hero,
      timeline,
      snapshot,
      primaryMarket: markets.primaryMarket,
      alternativeMarkets: markets.alternativeMarkets,
      params: { ...ASSUMPTIONS.defaultScenarioParams },
    });

    const neg = runAgentNegotiation(
      snapshot,
      scenarios,
      ASSUMPTIONS.defaultWeights,
      45,
      false
    );

    expect(neg.rounds).toHaveLength(2);
    expect(neg.rounds[0].proposals).toHaveLength(6);
    expect(neg.rounds[1].proposals).toHaveLength(7);
    expect(
      neg.rounds[1].proposals.some(
        (p) => p.agent_name === 'Decision Coordinator' && p.status === 'recommended'
      )
    ).toBe(true);
    expect(neg.rounds[0].disagreements.length).toBeGreaterThan(0);
  });
});
