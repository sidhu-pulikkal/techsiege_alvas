import { ASSUMPTIONS } from '@/config/assumptions';
import { haversineKm } from '@/config/demoShipments';
import { hashStringToSeed, mulberry32 } from '@/lib/prng';
import {
  CommodityId,
  RescueAllocation,
  RescuePartner,
  ScenarioResult,
  TwinSnapshot,
} from '@/lib/types';

export interface RescueAllocationSummary {
  eligible: boolean;
  eligibilityReason: string;
  requestedKg: number;
  totalAllocatedKg: number;
  unallocatedKg: number;
  partnersServed: number;
  eligiblePartnerCount: number;
  jainsFairnessIndex: number;
  allocations: RescueAllocation[];
}

export interface SimulatedImpactSummary {
  measured: {
    status: 'None yet';
    explanation: string;
  };
  simulatedPotential: {
    lossKgAvoided: number;
    lossInrAvoided: number;
    valueRecoveredInr: number;
    energyKwh: number;
    emissionsProxyKgCo2e: number;
    decisionLeadTimeMinutes: number | null;
    rescuedKg: number;
    partnersServed: number;
    jainsFairnessIndex: number;
  };
}

const PARTNER_TEMPLATES: {
  name: string;
  type: RescuePartner['type'];
  commodities: CommodityId[];
  pickupWindow: string;
}[] = [
  {
    name: 'Annapoorna Community Kitchen',
    type: 'Community Kitchen',
    commodities: ['tomato', 'banana_green', 'leafy_greens'],
    pickupWindow: 'Within 2h',
  },
  {
    name: 'Seva Harvest Food Bank',
    type: 'Food Bank',
    commodities: ['tomato', 'banana_green', 'leafy_greens'],
    pickupWindow: 'Today 13:00–19:00 IST',
  },
  {
    name: 'Janata Relief NGO Hub',
    type: 'NGO',
    commodities: ['tomato', 'banana_green'],
    pickupWindow: 'Within 3h',
  },
  {
    name: 'Sahara Midday Meal Kitchen',
    type: 'Community Kitchen',
    commodities: ['tomato', 'leafy_greens'],
    pickupWindow: 'Today 14:00–18:00 IST',
  },
  {
    name: 'Asha Surplus Redistribution',
    type: 'NGO',
    commodities: ['tomato', 'banana_green', 'leafy_greens'],
    pickupWindow: 'Within 4h',
  },
  {
    name: 'Gramin Nutrition Food Bank',
    type: 'Food Bank',
    commodities: ['banana_green', 'tomato'],
    pickupWindow: 'Today 15:00–20:00 IST',
  },
];

/**
 * Generates deterministic SAMPLE — unverified rescue partners within 3–25 km
 * around the vehicle's current coordinates. Easy to replace with a verified registry later.
 */
export function generateSampleRescuePartners(
  shipmentId: string,
  centerLat: number,
  centerLon: number,
  seed: number
): RescuePartner[] {
  const rng = mulberry32(seed ^ hashStringToSeed(`rescue:${shipmentId}`));

  return PARTNER_TEMPLATES.map((tpl, idx) => {
    // Spread partners around 3..25 km at distributed bearings
    const distanceTargetKm = 3.5 + rng() * 20.5; // 3.5..24.0 km
    const bearingRad =
      ((idx / PARTNER_TEMPLATES.length) * 360 + rng() * 35) * (Math.PI / 180);

    const dLat = (distanceTargetKm * Math.cos(bearingRad)) / 111.32;
    const dLon =
      (distanceTargetKm * Math.sin(bearingRad)) /
      (111.32 * Math.max(0.2, Math.cos((centerLat * Math.PI) / 180)));

    const lat = Number((centerLat + dLat).toFixed(5));
    const lon = Number((centerLon + dLon).toFixed(5));
    const actualDist = Number(
      haversineKm({ lat: centerLat, lon: centerLon }, { lat, lon }).toFixed(1)
    );

    // Capacities in 200..1500 kg range (rounded to 50 kg)
    const capacityKg = Math.round((200 + rng() * 1300) / 50) * 50;

    return {
      id: `rp-${shipmentId}-${idx + 1}`,
      name: tpl.name,
      type: tpl.type,
      lat,
      lon,
      distanceKm: Math.min(25, Math.max(3, actualDist)),
      acceptedCommodities: tpl.commodities,
      capacityKg,
      pickupWindow: tpl.pickupWindow,
      verificationBadge: 'SAMPLE — unverified' as const,
    };
  }).sort((a, b) => a.distanceKm - b.distanceKm);
}

/**
 * Jain's fairness index: (sum x_i)^2 / (n * sum x_i^2) over positive or active allocations.
 */
export function computeJainsFairnessIndex(values: number[]): number {
  const n = values.length;
  if (n === 0) return 0;
  const sum = values.reduce((acc, v) => acc + v, 0);
  if (sum <= 0) return 0;
  const sumSq = values.reduce((acc, v) => acc + v * v, 0);
  return Number(((sum * sum) / (n * sumSq)).toFixed(3));
}

/**
 * Max-min fair (water-filling) capacity-constrained food rescue allocation
 * within a distance limit. Strictly checks safety inspection and spoilage gates.
 */
export function allocateRescueMaxMin(args: {
  requestedKg: number;
  partners: RescuePartner[];
  maxDistanceKm: number;
  commodityId: CommodityId;
  safetyInspected: boolean;
  consumedLife: number;
  insufficientData: boolean;
}): RescueAllocationSummary {
  const {
    requestedKg,
    partners,
    maxDistanceKm,
    commodityId,
    safetyInspected,
    consumedLife,
    insufficientData,
  } = args;

  const eligiblePartners = partners.filter(
    (p) =>
      p.distanceKm <= maxDistanceKm &&
      p.acceptedCommodities.includes(commodityId)
  );

  // Hard safety gates before any allocation can happen
  if (consumedLife >= ASSUMPTIONS.lossThresholdConsumedLife) {
    return {
      eligible: false,
      eligibilityReason:
        'Food has crossed the 0.90 loss threshold and is not eligible for rescue.',
      requestedKg,
      totalAllocatedKg: 0,
      unallocatedKg: requestedKg,
      partnersServed: 0,
      eligiblePartnerCount: eligiblePartners.length,
      jainsFairnessIndex: 0,
      allocations: partners.map((partner) => ({ partner, allocatedKg: 0 })),
    };
  }

  if (!safetyInspected) {
    return {
      eligible: false,
      eligibilityReason:
        'Safety inspection by an authorised person is required before allocating rescued food.',
      requestedKg,
      totalAllocatedKg: 0,
      unallocatedKg: requestedKg,
      partnersServed: 0,
      eligiblePartnerCount: eligiblePartners.length,
      jainsFairnessIndex: 0,
      allocations: partners.map((partner) => ({ partner, allocatedKg: 0 })),
    };
  }

  if (insufficientData) {
    return {
      eligible: false,
      eligibilityReason:
        'Insufficient telemetry reliability (<60% or >3h gap) — manual safety clearance required.',
      requestedKg,
      totalAllocatedKg: 0,
      unallocatedKg: requestedKg,
      partnersServed: 0,
      eligiblePartnerCount: eligiblePartners.length,
      jainsFairnessIndex: 0,
      allocations: partners.map((partner) => ({ partner, allocatedKg: 0 })),
    };
  }

  if (eligiblePartners.length === 0 || requestedKg <= 0) {
    return {
      eligible: false,
      eligibilityReason:
        eligiblePartners.length === 0
          ? `No SAMPLE partners accepting this commodity within ${maxDistanceKm} km.`
          : 'Rescue allocation quantity is 0 kg.',
      requestedKg,
      totalAllocatedKg: 0,
      unallocatedKg: requestedKg,
      partnersServed: 0,
      eligiblePartnerCount: 0,
      jainsFairnessIndex: 0,
      allocations: partners.map((partner) => ({ partner, allocatedKg: 0 })),
    };
  }

  // Water-filling max-min fair allocation sorted by ascending capacity
  const sortedEligible = [...eligiblePartners].sort(
    (a, b) => a.capacityKg - b.capacityKg
  );
  const allocMap = new Map<string, number>();
  let remainingKg = requestedKg;

  for (let i = 0; i < sortedEligible.length; i += 1) {
    const remainingCount = sortedEligible.length - i;
    const equalShare = remainingKg / remainingCount;
    const partner = sortedEligible[i];
    const given = Math.min(partner.capacityKg, equalShare);
    allocMap.set(partner.id, given);
    remainingKg -= given;
  }

  // Round to nearest kg without exceeding capacities or total requestedKg
  let totalAllocatedKg = 0;
  const roundedAllocMap = new Map<string, number>();
  for (const p of sortedEligible) {
    const raw = allocMap.get(p.id) ?? 0;
    const rounded = Math.min(p.capacityKg, Math.floor(raw));
    roundedAllocMap.set(p.id, rounded);
    totalAllocatedKg += rounded;
  }

  // Distribute remaining fractional kg 1 kg at a time fairly to unsaturated partners
  let leftover = Math.min(
    requestedKg - totalAllocatedKg,
    sortedEligible.reduce((s, p) => s + p.capacityKg, 0) - totalAllocatedKg
  );
  let idx = 0;
  while (leftover >= 1 && idx < sortedEligible.length * 4) {
    const p = sortedEligible[idx % sortedEligible.length];
    const curr = roundedAllocMap.get(p.id) ?? 0;
    if (curr < p.capacityKg) {
      roundedAllocMap.set(p.id, curr + 1);
      totalAllocatedKg += 1;
      leftover -= 1;
    }
    idx += 1;
  }

  const allocations: RescueAllocation[] = partners.map((partner) => ({
    partner,
    allocatedKg: roundedAllocMap.get(partner.id) ?? 0,
  }));

  const eligibleAllocatedValues = eligiblePartners.map(
    (p) => roundedAllocMap.get(p.id) ?? 0
  );
  const partnersServed = eligibleAllocatedValues.filter((v) => v > 0).length;

  return {
    eligible: true,
    eligibilityReason:
      'Eligible for rescue (safety inspection confirmed; max-min fair allocation active).',
    requestedKg,
    totalAllocatedKg,
    unallocatedKg: Math.max(0, requestedKg - totalAllocatedKg),
    partnersServed,
    eligiblePartnerCount: eligiblePartners.length,
    jainsFairnessIndex: computeJainsFairnessIndex(eligibleAllocatedValues),
    allocations,
  };
}

/**
 * Computes Measured (always none yet) vs Simulated Potential impact metrics.
 * Avoids all percentage claims per integrity rule 3.
 */
export function computeSimulatedImpact(args: {
  snapshot: TwinSnapshot;
  baselineScenario: ScenarioResult;
  comparisonScenario: ScenarioResult;
  allocation: RescueAllocationSummary;
  decisionLeadTimeMinutes: number | null;
}): SimulatedImpactSummary {
  const {
    baselineScenario,
    comparisonScenario,
    allocation,
    decisionLeadTimeMinutes,
  } = args;

  const lossKgAvoided = Math.max(
    0,
    baselineScenario.kgByBand.Loss - comparisonScenario.kgByBand.Loss
  );
  const lossInrAvoided = Math.max(
    0,
    baselineScenario.expectedLossInr - comparisonScenario.expectedLossInr
  );
  const valueRecoveredInr =
    comparisonScenario.netValueInr - baselineScenario.netValueInr;

  return {
    measured: {
      status: 'None yet',
      explanation:
        'ChillGuard is a software-only simulation prototype; no physical deliveries, cold-chain diversions, or rescue handoffs have been verified on the ground yet.',
    },
    simulatedPotential: {
      lossKgAvoided,
      lossInrAvoided,
      valueRecoveredInr,
      energyKwh: comparisonScenario.energyKwh,
      emissionsProxyKgCo2e: comparisonScenario.emissionsProxyKgCo2e,
      decisionLeadTimeMinutes,
      rescuedKg: allocation.totalAllocatedKg,
      partnersServed: allocation.partnersServed,
      jainsFairnessIndex: allocation.jainsFairnessIndex,
    },
  };
}
