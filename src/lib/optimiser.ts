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

function minMaxScale(values: number[]): number[] {
  if (values.length <= 1) return values.map(() => 100);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = maxVal - minVal;
  if (span < 1e-6) return values.map(() => 100);
  return values.map((v) => ((v - minVal) / span) * 100);
}

/**
 * Filters scenarios by hard constraints first (BLOCKED options are never ranked),
 * then normalizes all four objectives (Quality, Economic, Energy, Social) onto a 0-100
 * scale across feasible alternatives so every slider re-ranks options proportionally.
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

  const maxRescued = Math.max(...feasible.map((s) => s.rescuedKg), 0);

  const rawQualities = feasible.map((sc) =>
    Math.max(
      0,
      Math.min(
        100,
        sc.arrivalQualityIndex.p50 * 0.7 + (1 - sc.lossProbability) * 30
      )
    )
  );
  const rawEconomics = feasible.map((sc) => sc.netValueInr);
  const rawEnergies = feasible.map((sc) => -sc.energyKwh);
  const rawSocials = feasible.map((sc) => {
    const totalKg = Math.max(
      1,
      Object.values(sc.kgByBand).reduce((sum, k) => sum + k, 0)
    );
    const gradePreservation =
      (sc.kgByBand.Good * 1.0 +
        sc.kgByBand.Watch * 0.65 +
        sc.kgByBand['At risk'] * 0.3 +
        sc.kgByBand.Critical * 0.1) /
      totalKg;
    if (maxRescued > 0) {
      const rescuedShare = sc.rescuedKg / maxRescued;
      return (
        rescuedShare * 70 +
        gradePreservation * 25 +
        (sc.arrivalQualityIndex.p50 / 100) * 5
      );
    }
    return gradePreservation * 90 + (sc.arrivalQualityIndex.p50 / 100) * 10;
  });

  const normQualities = minMaxScale(rawQualities);
  const normEconomics = minMaxScale(rawEconomics);
  const normEnergies = minMaxScale(rawEnergies);
  const normSocials = minMaxScale(rawSocials);

  const scoredInternal = feasible.map((sc, idx) => {
    const qualityScore = normQualities[idx];
    const economicScore = normEconomics[idx];
    const energyScore = normEnergies[idx];
    const socialScore = normSocials[idx];

    const exactTotalScore =
      qualityScore * normalizedWeights.quality +
      economicScore * normalizedWeights.economic +
      energyScore * normalizedWeights.energy +
      socialScore * normalizedWeights.social;

    return {
      exactTotalScore,
      item: {
        rank: 0,
        scenario: sc,
        totalScore: Number(exactTotalScore.toFixed(1)),
        breakdown: {
          qualityScore: Number(qualityScore.toFixed(1)),
          economicScore: Number(economicScore.toFixed(1)),
          energyScore: Number(energyScore.toFixed(1)),
          socialScore: Number(socialScore.toFixed(1)),
        },
      } satisfies RankedScenarioItem,
    };
  });

  // Sort using full precision, breaking ties by the user's highest-weighted objective first
  const priorityOrder: ('quality' | 'economic' | 'energy' | 'social')[] = (
    ['quality', 'economic', 'energy', 'social'] as const
  )
    .slice()
    .sort((a, b) => normalizedWeights[b] - normalizedWeights[a]);

  const metricByKey = (
    entry: (typeof scoredInternal)[number],
    key: 'quality' | 'economic' | 'energy' | 'social'
  ) => {
    if (key === 'quality') return entry.item.breakdown.qualityScore;
    if (key === 'economic') return entry.item.breakdown.economicScore;
    if (key === 'energy') return entry.item.breakdown.energyScore;
    return entry.item.breakdown.socialScore;
  };

  scoredInternal.sort((a, b) => {
    const scoreDiff = b.exactTotalScore - a.exactTotalScore;
    if (Math.abs(scoreDiff) > 1e-6) return scoreDiff;
    for (const key of priorityOrder) {
      if (normalizedWeights[key] <= 0) continue;
      const objDiff = metricByKey(b, key) - metricByKey(a, key);
      if (Math.abs(objDiff) > 1e-6) return objDiff;
    }
    return b.item.scenario.netValueInr - a.item.scenario.netValueInr;
  });

  const ranked = scoredInternal.map((entry, idx) => ({
    ...entry.item,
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
