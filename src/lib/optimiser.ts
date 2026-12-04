import { OptimiserWeights, ScenarioResult } from '@/lib/types';

export interface RankedScenarioItem {
  rank: number;
  scenario: ScenarioResult;
  totalScore: number;
  breakdown: {
    qualityScore: number;
    economicScore: number;
    energyScore: number;
    socialScore: number;
  };
}

export interface OptimiserOutput {
  normalizedWeights: OptimiserWeights;
  ranked: RankedScenarioItem[];
  blocked: ScenarioResult[];
  whyFirst: string;
}

export function normalizeWeights(weights: OptimiserWeights): OptimiserWeights {
  const sum =
    Math.max(0, weights.quality) +
    Math.max(0, weights.economic) +
    Math.max(0, weights.energy) +
    Math.max(0, weights.social);

  if (sum <= 0) {
    return { quality: 0.25, economic: 0.25, energy: 0.25, social: 0.25 };
  }

  return {
    quality: Number((Math.max(0, weights.quality) / sum).toFixed(4)),
    economic: Number((Math.max(0, weights.economic) / sum).toFixed(4)),
    energy: Number((Math.max(0, weights.energy) / sum).toFixed(4)),
    social: Number((Math.max(0, weights.social) / sum).toFixed(4)),
  };
}

/**
 * Filters scenarios by hard constraints first (BLOCKED options are never ranked),
 * then scores feasible options across Quality, Economic, Energy, and Social objectives.
 */
export function rankScenarios(
  scenarios: ScenarioResult[],
  rawWeights: OptimiserWeights
): OptimiserOutput {
  const normalizedWeights = normalizeWeights(rawWeights);
  const feasible = scenarios.filter((s) => s.feasible);
  const blocked = scenarios.filter((s) => !s.feasible);

  if (feasible.length === 0) {
    return {
      normalizedWeights,
      ranked: [],
      blocked,
      whyFirst:
        'All scenarios failed at least one hard safety or capacity constraint; none can be ranked automatically.',
    };
  }

  const maxNet = Math.max(...feasible.map((s) => s.netValueInr));
  const minNet = Math.min(...feasible.map((s) => s.netValueInr));
  const netRange = Math.max(1, maxNet - minNet);

  const maxEnergy = Math.max(...feasible.map((s) => s.energyKwh));
  const minEnergy = Math.min(...feasible.map((s) => s.energyKwh));
  const energyRange = Math.max(0.01, maxEnergy - minEnergy);

  const maxRescued = Math.max(...feasible.map((s) => s.rescuedKg), 1);

  const scored: RankedScenarioItem[] = feasible.map((sc) => {
    // Quality: 70% arrival QI + 30% (1 - lossProbability)
    const qualityScore = Math.max(
      0,
      Math.min(
        100,
        sc.arrivalQualityIndex.p50 * 0.7 + (1 - sc.lossProbability) * 30
      )
    );

    // Economic: normalized net value across feasible options
    const economicScore =
      feasible.length === 1
        ? 100
        : ((sc.netValueInr - minNet) / netRange) * 100;

    // Energy: lower kWh scores higher
    const energyScore =
      feasible.length === 1 || maxEnergy === minEnergy
        ? 100
        : ((maxEnergy - sc.energyKwh) / energyRange) * 100;

    // Social: rescued food + food preserved from spoilage loss
    const totalKg = Math.max(
      1,
      Object.values(sc.kgByBand).reduce((sum, k) => sum + k, 0)
    );
    const preservedRatio = (totalKg - sc.kgByBand.Loss) / totalKg;
    const rescuedRatio = sc.rescuedKg / maxRescued;
    const socialScore = Math.min(100, rescuedRatio * 60 + preservedRatio * 40);

    const totalScore =
      qualityScore * normalizedWeights.quality +
      economicScore * normalizedWeights.economic +
      energyScore * normalizedWeights.energy +
      socialScore * normalizedWeights.social;

    return {
      rank: 0,
      scenario: sc,
      totalScore: Number(totalScore.toFixed(1)),
      breakdown: {
        qualityScore: Number(qualityScore.toFixed(1)),
        economicScore: Number(economicScore.toFixed(1)),
        energyScore: Number(energyScore.toFixed(1)),
        socialScore: Number(socialScore.toFixed(1)),
      },
    };
  });

  scored.sort(
    (a, b) =>
      b.totalScore - a.totalScore ||
      b.scenario.netValueInr - a.scenario.netValueInr
  );

  const ranked = scored.map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));

  const first = ranked[0];
  const second = ranked[1];
  const baseline = feasible.find((s) => s.id === 'A') ?? scenarios[0];

  const netDiffVsBaseline = first.scenario.netValueInr - baseline.netValueInr;
  const runnerUpText = second
    ? ` ahead of #2 (${second.scenario.id}: ${second.scenario.name}, score ${second.totalScore})`
    : '';

  const whyFirst = `Scenario ${first.scenario.id} (${first.scenario.name}) ranked #1 with weighted score ${first.totalScore}/100${runnerUpText}. Under weights Q ${(normalizedWeights.quality * 100).toFixed(0)}% / E ${(normalizedWeights.economic * 100).toFixed(0)}% / En ${(normalizedWeights.energy * 100).toFixed(0)}% / S ${(normalizedWeights.social * 100).toFixed(0)}%, it delivers ₹${first.scenario.netValueInr.toLocaleString('en-IN')} net value (${netDiffVsBaseline >= 0 ? '+' : ''}₹${netDiffVsBaseline.toLocaleString('en-IN')} vs baseline A), arrival QI P50 ${first.scenario.arrivalQualityIndex.p50.toFixed(1)}, ${(first.scenario.lossProbability * 100).toFixed(1)}% loss probability, ${first.scenario.energyKwh} kWh energy, and ${first.scenario.rescuedKg} kg rescued (model estimate).`;

  return {
    normalizedWeights,
    ranked,
    blocked,
    whyFirst,
  };
}
