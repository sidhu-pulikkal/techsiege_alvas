import { ASSUMPTIONS } from '@/config/assumptions';
import { COMMODITIES } from '@/config/commodities';
import { haversineKm } from '@/config/demoShipments';
import { hashStringToSeed } from '@/lib/prng';
import {
  classifyRiskBand,
  computeQualityIndex,
  getBandPriceFactor,
  runMonteCarloForecast,
} from '@/lib/shelfLife';
import { simulate, SimulationTimeline } from '@/lib/simulator';
import { addMinutesISO, diffMinutes } from '@/lib/time';
import { buildTwinSnapshot } from '@/lib/twin';
import {
  MarketPriceRecord,
  RiskLevel,
  ScenarioId,
  ScenarioParams,
  ScenarioResult,
  Shipment,
  TwinSnapshot,
} from '@/lib/types';
import { CorridorWeatherData, getBlendedAmbientTempAtMs } from '@/lib/weather';

export interface FutureEngineInput {
  shipment: Shipment;
  timeline: SimulationTimeline;
  snapshot: TwinSnapshot;
  primaryMarket: MarketPriceRecord;
  alternativeMarkets: MarketPriceRecord[];
  params: ScenarioParams;
  weatherData?: CorridorWeatherData;
  /** Optional start delay in minutes (used by Early Intervention Window). */
  interventionDelayMinutes?: number;
  /** Optional Monte Carlo run count override for internal sensitivity sweeps. */
  mcRunsOverride?: number;
  /** Optional scenario IDs to compute (skips unneeded Monte Carlo work). */
  scenarioFilter?: ScenarioId[];
  /** Skip P10-P90 time trajectory bucketing when only arrival metrics are needed. */
  skipTrajectory?: boolean;
}

export interface EarlyInterventionResult {
  evaluatedScenarioId: ScenarioId;
  windowMinutes: number | null;
  status: 'act_within' | 'already_blocked' | 'always_feasible';
  label: string;
  checks: { delayMinutes: number; feasible: boolean; lossProbability: number; netValueInr: number }[];
}

export interface CounterfactualBranchResult {
  branchSimTime: string;
  actionId: ScenarioId;
  actionName: string;
  actualTimeline: SimulationTimeline;
  actualBaselineResult: ScenarioResult;
  counterfactualResult: ScenarioResult;
  disclaimer: 'COUNTERFACTUAL SIMULATION — not proof of what would have happened.';
}

function emptyBands(): Record<RiskLevel | 'Loss', number> {
  return { Good: 0, Watch: 0, 'At risk': 0, Critical: 0, Loss: 0 };
}

function assignPortionToBand(
  bands: Record<RiskLevel | 'Loss', number>,
  kg: number,
  qi: number,
  consumedLife: number
) {
  if (consumedLife >= ASSUMPTIONS.lossThresholdConsumedLife) {
    bands.Loss = Math.round(bands.Loss + kg);
  } else {
    const band = classifyRiskBand(qi);
    bands[band] = Math.round(bands[band] + kg);
  }
}

function estimateRemainingReeferActiveHours(
  simTimeIso: string,
  durationHours: number,
  shipment: Shipment
): number {
  const startMs = new Date(simTimeIso).getTime();
  const endMs = startMs + durationHours * 3600_000;
  let failedHours = 0;

  for (const ev of shipment.events) {
    if (ev.type !== 'refrigeration_failure') continue;
    const evStart = new Date(ev.startSimTime).getTime();
    const evEnd = evStart + ev.durationMinutes * 60_000;
    const overlapStart = Math.max(startMs, evStart);
    const overlapEnd = Math.min(endMs, evEnd);
    if (overlapEnd > overlapStart) {
      failedHours += (overlapEnd - overlapStart) / 3600_000;
    }
  }
  return Math.max(0, durationHours - failedHours);
}

function computeDistanceAndHoursToMarket(
  snapshot: TwinSnapshot,
  market: MarketPriceRecord,
  avgSpeedKmh: number
): { distanceKm: number; hours: number } {
  const lat = market.lat ?? snapshot.position.lat;
  const lon = market.lon ?? snapshot.position.lon;
  const straightKm = haversineKm(
    { lat: snapshot.position.lat, lon: snapshot.position.lon },
    { lat, lon }
  );
  const roadKm = Math.max(5, Number((straightKm * 1.3).toFixed(1)));
  const hours = Number((roadKm / Math.max(20, avgSpeedKmh)).toFixed(2));
  return { distanceKm: roadKm, hours };
}

function evaluateConstraints(args: {
  shipment: Shipment;
  snapshot: TwinSnapshot;
  lossProbability: number;
  medianConsumedLife: number;
  hasRoute: boolean;
  storageKg?: number;
  storageSetpointC?: number;
  isRescue?: boolean;
  rescueSafetyInspected?: boolean;
}): { feasible: boolean; humanReviewRequired: boolean; blockReasons: string[] } {
  const blockReasons: string[] = [];
  const commodity = COMMODITIES[args.shipment.commodityId];

  if (args.lossProbability > ASSUMPTIONS.constraints.maxFreshSaleLossProbability) {
    blockReasons.push(
      `Loss probability ${(args.lossProbability * 100).toFixed(1)}% exceeds 25% limit`
    );
  }
  if (
    args.medianConsumedLife >
    ASSUMPTIONS.constraints.maxMedianConsumedLifeAtDelivery
  ) {
    blockReasons.push(
      `Median consumed life ${args.medianConsumedLife.toFixed(2)} exceeds 0.85 limit`
    );
  }
  if (args.shipment.quantityKg > ASSUMPTIONS.economics.truckCapacityKg) {
    blockReasons.push(
      `Load ${args.shipment.quantityKg} kg exceeds truck capacity (${ASSUMPTIONS.economics.truckCapacityKg} kg)`
    );
  }
  if (
    args.storageKg !== undefined &&
    args.storageKg > ASSUMPTIONS.economics.coldStorageCapacityKg
  ) {
    blockReasons.push(
      `Load ${args.storageKg} kg exceeds cold-storage capacity (${ASSUMPTIONS.economics.coldStorageCapacityKg} kg)`
    );
  }
  if (!args.hasRoute) {
    blockReasons.push('No valid road route or target market available');
  }
  if (
    args.storageSetpointC !== undefined &&
    commodity.chillInjuryBelowC !== null &&
    args.storageSetpointC < commodity.chillInjuryBelowC
  ) {
    blockReasons.push(
      `Storage setpoint ${args.storageSetpointC}°C is below chill-injury limit (${commodity.chillInjuryBelowC}°C)`
    );
  }
  if (args.isRescue && !args.rescueSafetyInspected) {
    blockReasons.push(
      'Safety inspection by an authorised person is required before food rescue'
    );
  }

  const humanReviewRequired = args.snapshot.insufficientData;

  return {
    feasible: blockReasons.length === 0,
    humanReviewRequired,
    blockReasons,
  };
}

/**
 * Evaluates Scenarios A–E deterministically from the exact same TwinSnapshot.
 */
export function evaluateScenarios(input: FutureEngineInput): ScenarioResult[] {
  const {
    shipment,
    snapshot,
    primaryMarket,
    alternativeMarkets,
    params,
    weatherData,
    interventionDelayMinutes = 0,
    mcRunsOverride,
    scenarioFilter,
    skipTrajectory = false,
  } = input;

  const filterSet = scenarioFilter ? new Set(scenarioFilter) : null;
  const needA = !filterSet || filterSet.has('A');
  const needB = !filterSet || filterSet.has('B');
  const needC = !filterSet || filterSet.has('C');
  const needD = !filterSet || filterSet.has('D');
  const needE = !filterSet || filterSet.has('E');
  const needMcA = needA || needD || needE;

  const commodity = COMMODITIES[shipment.commodityId];
  const simTime = snapshot.simTime;
  const simTimeMs = new Date(simTime).getTime();
  const tonnes = shipment.quantityKg / 1000;
  const latest = input.timeline.steps[input.timeline.steps.length - 1];
  const remainingBaseHours = Math.max(
    0.2,
    snapshot.position.distanceRemainingKm /
      Math.max(20, shipment.route.avgSpeedKmh)
  );
  const confidenceLabel = snapshot.insufficientData
    ? 'Low (Human review required)'
    : snapshot.dataCompleteness >= 90
      ? 'High'
      : 'Moderate';

  const makeAmbientLookup =
    (totalHours: number) =>
    (offsetHours: number): number => {
      const futureMs = simTimeMs + offsetHours * 3_600_000;
      const frac =
        totalHours > 0
          ? latest.progress +
            (1 - latest.progress) * Math.min(1, offsetHours / totalHours)
          : 1;
      return getBlendedAmbientTempAtMs(futureMs, frac, weatherData).tempC;
    };

  const baseMcSeed =
    shipment.seed ^
    hashStringToSeed(`${snapshot.snapshotId}:${interventionDelayMinutes}`);

  const futureEvents = shipment.events.filter((ev) => {
    const endMs =
      new Date(ev.startSimTime).getTime() + ev.durationMinutes * 60_000;
    return endMs > simTimeMs;
  });

  const fullRevenuePrimary = shipment.quantityKg * primaryMarket.modalPricePerKg;
  const logisticsA = Math.round(
    snapshot.position.distanceRemainingKm * ASSUMPTIONS.economics.truckInrPerKm
  );
  const reeferHoursA = needMcA
    ? estimateRemainingReeferActiveHours(simTime, remainingBaseHours, shipment)
    : 0;
  const arrivalTimeA = addMinutesISO(simTime, Math.round(remainingBaseHours * 60));

  // -------------------------------------------------------
  // Scenario A: Continue route (baseline)
  // -------------------------------------------------------
  const mcA = needMcA
    ? runMonteCarloForecast({
        seed: baseMcSeed ^ 0x11,
        simTimeIso: simTime,
        initialQuality: shipment.initialQuality,
        currentConsumedLife: latest.consumedLife,
        currentTempC: latest.effectiveTempC,
        commodity,
        remainingTravelHours: remainingBaseHours,
        ambientTempAtOffsetHours: makeAmbientLookup(remainingBaseHours),
        activeAndFutureEvents: futureEvents,
        dataCompletenessPct: snapshot.dataCompleteness,
        hasLongGap: input.timeline.validation.hasLongGap,
        hasSuspectDrift: input.timeline.validation.hasSuspectDrift,
        runs: mcRunsOverride,
        skipTrajectory,
      })
    : null;

  const priceFactorA = mcA
    ? getBandPriceFactor(mcA.arrivalQualityIndex.p50, mcA.arrivalConsumedLife.p50)
    : 1;

  let scenarioA: ScenarioResult | null = null;
  if (needA && mcA) {
    const bandsA = emptyBands();
    assignPortionToBand(
      bandsA,
      shipment.quantityKg,
      mcA.arrivalQualityIndex.p50,
      mcA.arrivalConsumedLife.p50
    );
    const revenueA = Math.round(fullRevenuePrimary * priceFactorA);
    const energyKwhA = Number(
      (reeferHoursA * tonnes * ASSUMPTIONS.economics.reeferKwPerTonne).toFixed(2)
    );
    const energyCostA = Math.round(
      energyKwhA * ASSUMPTIONS.economics.electricityInrPerKwh
    );
    const constraintsA = evaluateConstraints({
      shipment,
      snapshot,
      lossProbability: mcA.lossProbability,
      medianConsumedLife: mcA.arrivalConsumedLife.p50,
      hasRoute: shipment.route.coordinates.length >= 2 && shipment.route.distanceKm > 0,
    });

    scenarioA = {
      id: 'A',
      name: 'Continue Route (Baseline)',
      description: `Proceed directly to ${shipment.destination.name} (${primaryMarket.market}, ₹${primaryMarket.modalPricePerKg}/kg).`,
      arrivalTime: arrivalTimeA,
      arrivalQualityIndex: mcA.arrivalQualityIndex,
      arrivalConsumedLife: mcA.arrivalConsumedLife,
      lossProbability: mcA.lossProbability,
      kgByBand: bandsA,
      expectedRevenueInr: revenueA,
      logisticsCostInr: logisticsA,
      energyKwh: energyKwhA,
      energyCostInr: energyCostA,
      emissionsProxyKgCo2e: Number(
        (energyKwhA * ASSUMPTIONS.economics.gridEmissionKgCo2ePerKwh).toFixed(2)
      ),
      storageCostInr: 0,
      expectedLossInr: Math.max(0, Math.round(fullRevenuePrimary - revenueA)),
      netValueInr: revenueA - logisticsA - energyCostA,
      rescuedKg: 0,
      feasible: constraintsA.feasible,
      humanReviewRequired: constraintsA.humanReviewRequired,
      blockReasons: constraintsA.blockReasons,
      confidenceLabel,
      qiTrajectory: mcA.trajectory,
    };
  }

  // -------------------------------------------------------
  // Scenario B: Reroute to nearest / selected alternative market
  // -------------------------------------------------------
  const chosenAltMarket =
    alternativeMarkets[
      Math.min(
        Math.max(0, params.rerouteMarketIndex),
        Math.max(0, alternativeMarkets.length - 1)
      )
    ] ?? primaryMarket;

  let scenarioB: ScenarioResult | null = null;
  if (needB) {
    const altTrip = computeDistanceAndHoursToMarket(
      snapshot,
      chosenAltMarket,
      shipment.route.avgSpeedKmh
    );
    const delayHours = interventionDelayMinutes / 60;
    const effectiveAltHours = Math.max(0.2, altTrip.hours + delayHours * 0.5);
    const effectiveAltKm = altTrip.distanceKm;

    const mcB = runMonteCarloForecast({
      seed: baseMcSeed ^ 0x22,
      simTimeIso: simTime,
      initialQuality: shipment.initialQuality,
      currentConsumedLife: latest.consumedLife,
      currentTempC: latest.effectiveTempC,
      commodity,
      remainingTravelHours: effectiveAltHours,
      ambientTempAtOffsetHours: makeAmbientLookup(effectiveAltHours),
      activeAndFutureEvents: futureEvents,
      dataCompletenessPct: snapshot.dataCompleteness,
      hasLongGap: input.timeline.validation.hasLongGap,
      hasSuspectDrift: input.timeline.validation.hasSuspectDrift,
      runs: mcRunsOverride,
      skipTrajectory,
    });

    const bandsB = emptyBands();
    assignPortionToBand(
      bandsB,
      shipment.quantityKg,
      mcB.arrivalQualityIndex.p50,
      mcB.arrivalConsumedLife.p50
    );
    const priceFactorB = getBandPriceFactor(
      mcB.arrivalQualityIndex.p50,
      mcB.arrivalConsumedLife.p50
    );
    const fullRevenueB = shipment.quantityKg * chosenAltMarket.modalPricePerKg;
    const revenueB = Math.round(fullRevenueB * priceFactorB);
    const rerouteHandlingCostB = 1800;
    const logisticsB = Math.round(
      effectiveAltKm * ASSUMPTIONS.economics.truckInrPerKm + rerouteHandlingCostB
    );
    const reeferHoursB = estimateRemainingReeferActiveHours(
      simTime,
      effectiveAltHours,
      shipment
    );
    const energyKwhB = Number(
      (reeferHoursB * tonnes * ASSUMPTIONS.economics.reeferKwPerTonne).toFixed(2)
    );
    const energyCostB = Math.round(
      energyKwhB * ASSUMPTIONS.economics.electricityInrPerKwh
    );
    const constraintsB = evaluateConstraints({
      shipment,
      snapshot,
      lossProbability: mcB.lossProbability,
      medianConsumedLife: mcB.arrivalConsumedLife.p50,
      hasRoute: alternativeMarkets.length > 0 && effectiveAltKm > 0,
    });

    scenarioB = {
      id: 'B',
      name: `Reroute → ${chosenAltMarket.market}`,
      description: `Divert ${effectiveAltKm} km to ${chosenAltMarket.market} (${chosenAltMarket.arrivalDate}, ₹${chosenAltMarket.modalPricePerKg}/kg).`,
      arrivalTime: addMinutesISO(simTime, Math.round(effectiveAltHours * 60)),
      arrivalQualityIndex: mcB.arrivalQualityIndex,
      arrivalConsumedLife: mcB.arrivalConsumedLife,
      lossProbability: mcB.lossProbability,
      kgByBand: bandsB,
      expectedRevenueInr: revenueB,
      logisticsCostInr: logisticsB,
      energyKwh: energyKwhB,
      energyCostInr: energyCostB,
      emissionsProxyKgCo2e: Number(
        (energyKwhB * ASSUMPTIONS.economics.gridEmissionKgCo2ePerKwh).toFixed(2)
      ),
      storageCostInr: 0,
      expectedLossInr: Math.max(0, Math.round(fullRevenueB - revenueB)),
      netValueInr: revenueB - logisticsB - energyCostB,
      rescuedKg: 0,
      feasible: constraintsB.feasible,
      humanReviewRequired: constraintsB.humanReviewRequired,
      blockReasons: constraintsB.blockReasons,
      confidenceLabel,
      qiTrajectory: mcB.trajectory,
    };
  }

  // -------------------------------------------------------
  // Scenario C: Cold-storage transfer (detour + hold + continue)
  // -------------------------------------------------------
  let scenarioC: ScenarioResult | null = null;
  if (needC) {
    const detourHours =
      (params.coldStorageDetourMinutes + interventionDelayMinutes) / 60;
    const holdHours = params.coldStorageHoldHours;
    const totalHoursC = detourHours + holdHours + remainingBaseHours;

    const mcC = runMonteCarloForecast({
      seed: baseMcSeed ^ 0x33,
      simTimeIso: simTime,
      initialQuality: shipment.initialQuality,
      currentConsumedLife: latest.consumedLife,
      currentTempC: latest.effectiveTempC,
      commodity,
      remainingTravelHours: remainingBaseHours,
      ambientTempAtOffsetHours: makeAmbientLookup(totalHoursC),
      activeAndFutureEvents: futureEvents,
      dataCompletenessPct: snapshot.dataCompleteness,
      hasLongGap: input.timeline.validation.hasLongGap,
      hasSuspectDrift: input.timeline.validation.hasSuspectDrift,
      coldStorageSegment: {
        detourHours,
        holdHours,
        storageSetpointC: params.coldStorageSetpointC,
      },
      runs: mcRunsOverride,
      skipTrajectory,
    });

    const bandsC = emptyBands();
    assignPortionToBand(
      bandsC,
      shipment.quantityKg,
      mcC.arrivalQualityIndex.p50,
      mcC.arrivalConsumedLife.p50
    );
    const priceFactorC = getBandPriceFactor(
      mcC.arrivalQualityIndex.p50,
      mcC.arrivalConsumedLife.p50
    );
    const revenueC = Math.round(fullRevenuePrimary * priceFactorC);
    const detourKmC = Number(
      (
        (params.coldStorageDetourMinutes / 60) *
        shipment.route.avgSpeedKmh
      ).toFixed(1)
    );
    const logisticsC = Math.round(
      (snapshot.position.distanceRemainingKm + detourKmC) *
        ASSUMPTIONS.economics.truckInrPerKm
    );
    const storageDays = holdHours / 24;
    const storageEnergyKwh =
      storageDays * tonnes * ASSUMPTIONS.economics.coldStorageKwhPerTonneDay;
    const truckReeferKwhC =
      estimateRemainingReeferActiveHours(simTime, detourHours + remainingBaseHours, shipment) *
      tonnes *
      ASSUMPTIONS.economics.reeferKwPerTonne;
    const energyKwhC = Number((storageEnergyKwh + truckReeferKwhC).toFixed(2));
    const energyCostC = Math.round(
      energyKwhC * ASSUMPTIONS.economics.electricityInrPerKwh
    );
    const storageCostC = Math.round(
      storageDays * tonnes * ASSUMPTIONS.economics.coldStorageInrPerTonneDay +
        tonnes * ASSUMPTIONS.economics.coldStorageHandlingInrPerTonne
    );

    const constraintsC = evaluateConstraints({
      shipment,
      snapshot,
      lossProbability: mcC.lossProbability,
      medianConsumedLife: mcC.arrivalConsumedLife.p50,
      hasRoute: shipment.route.coordinates.length >= 2,
      storageKg: shipment.quantityKg,
      storageSetpointC: params.coldStorageSetpointC,
    });

    scenarioC = {
      id: 'C',
      name: 'Cold-Storage Transfer',
      description: `Detour ${params.coldStorageDetourMinutes}m, hold ${holdHours}h at ${params.coldStorageSetpointC}°C, then complete delivery.`,
      arrivalTime: addMinutesISO(simTime, Math.round(totalHoursC * 60)),
      arrivalQualityIndex: mcC.arrivalQualityIndex,
      arrivalConsumedLife: mcC.arrivalConsumedLife,
      lossProbability: mcC.lossProbability,
      kgByBand: bandsC,
      expectedRevenueInr: revenueC,
      logisticsCostInr: logisticsC,
      energyKwh: energyKwhC,
      energyCostInr: energyCostC,
      emissionsProxyKgCo2e: Number(
        (energyKwhC * ASSUMPTIONS.economics.gridEmissionKgCo2ePerKwh).toFixed(2)
      ),
      storageCostInr: storageCostC,
      expectedLossInr: Math.max(0, Math.round(fullRevenuePrimary - revenueC)),
      netValueInr: revenueC - logisticsC - energyCostC - storageCostC,
      rescuedKg: 0,
      feasible: constraintsC.feasible,
      humanReviewRequired: constraintsC.humanReviewRequired,
      blockReasons: constraintsC.blockReasons,
      confidenceLabel,
      qiTrajectory: mcC.trajectory,
    };
  }

  // -------------------------------------------------------
  // Scenario D: Early partial sale (sell fraction now, rest continues)
  // -------------------------------------------------------
  let scenarioD: ScenarioResult | null = null;
  if (needD && mcA) {
    const earlyFrac = Math.min(0.85, Math.max(0.1, params.earlySaleFraction));
    const soldEarlyKg = Math.round(shipment.quantityKg * earlyFrac);
    const restKgD = shipment.quantityKg - soldEarlyKg;

    const earlyDropHours = 0.4 + interventionDelayMinutes / 60;
    const mcDEarly = runMonteCarloForecast({
      seed: baseMcSeed ^ 0x44,
      simTimeIso: simTime,
      initialQuality: shipment.initialQuality,
      currentConsumedLife: latest.consumedLife,
      currentTempC: latest.effectiveTempC,
      commodity,
      remainingTravelHours: earlyDropHours,
      ambientTempAtOffsetHours: makeAmbientLookup(earlyDropHours),
      activeAndFutureEvents: futureEvents,
      dataCompletenessPct: snapshot.dataCompleteness,
      hasLongGap: input.timeline.validation.hasLongGap,
      hasSuspectDrift: input.timeline.validation.hasSuspectDrift,
      runs: mcRunsOverride,
      skipTrajectory,
    });

    const bandsD = emptyBands();
    assignPortionToBand(
      bandsD,
      soldEarlyKg,
      mcDEarly.arrivalQualityIndex.p50,
      mcDEarly.arrivalConsumedLife.p50
    );
    assignPortionToBand(
      bandsD,
      restKgD,
      mcA.arrivalQualityIndex.p50,
      mcA.arrivalConsumedLife.p50
    );

    const earlyPriceFactor = getBandPriceFactor(
      mcDEarly.arrivalQualityIndex.p50,
      mcDEarly.arrivalConsumedLife.p50
    );
    const earlyRevenueD =
      soldEarlyKg * chosenAltMarket.modalPricePerKg * earlyPriceFactor;
    const restRevenueD = restKgD * primaryMarket.modalPricePerKg * priceFactorA;
    const revenueD = Math.round(earlyRevenueD + restRevenueD);

    const detourCostD = Math.round(15 * ASSUMPTIONS.economics.truckInrPerKm);
    const logisticsD = logisticsA + detourCostD;
    const energyKwhD = Number(
      (
        (reeferHoursA + earlyDropHours * 0.5) *
        tonnes *
        ASSUMPTIONS.economics.reeferKwPerTonne
      ).toFixed(2)
    );
    const energyCostD = Math.round(
      energyKwhD * ASSUMPTIONS.economics.electricityInrPerKwh
    );

    const blendedArrivalQiP50 = Number(
      (
        mcDEarly.arrivalQualityIndex.p50 * earlyFrac +
        mcA.arrivalQualityIndex.p50 * (1 - earlyFrac)
      ).toFixed(2)
    );
    const blendedConsumedP50 = Number(
      (
        mcDEarly.arrivalConsumedLife.p50 * earlyFrac +
        mcA.arrivalConsumedLife.p50 * (1 - earlyFrac)
      ).toFixed(3)
    );
    const worstLossProbD = Math.max(mcDEarly.lossProbability, mcA.lossProbability);

    const constraintsD = evaluateConstraints({
      shipment,
      snapshot,
      lossProbability: worstLossProbD,
      medianConsumedLife: blendedConsumedP50,
      hasRoute: alternativeMarkets.length > 0 && shipment.route.coordinates.length >= 2,
    });

    scenarioD = {
      id: 'D',
      name: `Early Partial Sale (${Math.round(earlyFrac * 100)}%)`,
      description: `Sell ${soldEarlyKg} kg near ${chosenAltMarket.market} now; remaining ${restKgD} kg continues to ${shipment.destination.name}.`,
      arrivalTime: arrivalTimeA,
      arrivalQualityIndex: {
        p10: Number(
          (
            mcDEarly.arrivalQualityIndex.p10 * earlyFrac +
            mcA.arrivalQualityIndex.p10 * (1 - earlyFrac)
          ).toFixed(2)
        ),
        p50: blendedArrivalQiP50,
        p90: Number(
          (
            mcDEarly.arrivalQualityIndex.p90 * earlyFrac +
            mcA.arrivalQualityIndex.p90 * (1 - earlyFrac)
          ).toFixed(2)
        ),
      },
      arrivalConsumedLife: {
        p10: Number(
          (
            mcDEarly.arrivalConsumedLife.p10 * earlyFrac +
            mcA.arrivalConsumedLife.p10 * (1 - earlyFrac)
          ).toFixed(3)
        ),
        p50: blendedConsumedP50,
        p90: Number(
          (
            mcDEarly.arrivalConsumedLife.p90 * earlyFrac +
            mcA.arrivalConsumedLife.p90 * (1 - earlyFrac)
          ).toFixed(3)
        ),
      },
      lossProbability: worstLossProbD,
      kgByBand: bandsD,
      expectedRevenueInr: revenueD,
      logisticsCostInr: logisticsD,
      energyKwh: energyKwhD,
      energyCostInr: energyCostD,
      emissionsProxyKgCo2e: Number(
        (energyKwhD * ASSUMPTIONS.economics.gridEmissionKgCo2ePerKwh).toFixed(2)
      ),
      storageCostInr: 0,
      expectedLossInr: Math.max(0, Math.round(fullRevenuePrimary - revenueD)),
      netValueInr: revenueD - logisticsD - energyCostD,
      rescuedKg: 0,
      feasible: constraintsD.feasible,
      humanReviewRequired: constraintsD.humanReviewRequired,
      blockReasons: constraintsD.blockReasons,
      confidenceLabel,
      qiTrajectory: skipTrajectory
        ? []
        : mcA.trajectory.map((pt, idx) => {
            const earlyPt =
              mcDEarly.trajectory[idx] ??
              mcDEarly.trajectory[mcDEarly.trajectory.length - 1];
            return {
              simTime: pt.simTime,
              p10: Number(
                (earlyPt.p10 * earlyFrac + pt.p10 * (1 - earlyFrac)).toFixed(1)
              ),
              p50: Number(
                (earlyPt.p50 * earlyFrac + pt.p50 * (1 - earlyFrac)).toFixed(1)
              ),
              p90: Number(
                (earlyPt.p90 * earlyFrac + pt.p90 * (1 - earlyFrac)).toFixed(1)
              ),
            };
          }),
    };
  }

  // -------------------------------------------------------
  // Scenario E: Food rescue allocation (fraction rescued, rest continues)
  // -------------------------------------------------------
  let scenarioE: ScenarioResult | null = null;
  if (needE && mcA) {
    const rescueFrac = Math.min(0.6, Math.max(0.1, params.rescueFraction));
    const rescuedKg = Math.round(shipment.quantityKg * rescueFrac);
    const restKgE = shipment.quantityKg - rescuedKg;

    const bandsE = emptyBands();
    assignPortionToBand(
      bandsE,
      rescuedKg,
      latest.qualityIndex,
      latest.consumedLife
    );
    assignPortionToBand(
      bandsE,
      restKgE,
      mcA.arrivalQualityIndex.p50,
      mcA.arrivalConsumedLife.p50
    );

    const revenueE = Math.round(
      restKgE * primaryMarket.modalPricePerKg * priceFactorA
    );
    const rescueDetourCost = Math.round(12 * ASSUMPTIONS.economics.truckInrPerKm);
    const logisticsE = logisticsA + rescueDetourCost;
    const energyKwhE = Number(
      (
        reeferHoursA *
        (restKgE / 1000) *
        ASSUMPTIONS.economics.reeferKwPerTonne
      ).toFixed(2)
    );
    const energyCostE = Math.round(
      energyKwhE * ASSUMPTIONS.economics.electricityInrPerKwh
    );

    const constraintsE = evaluateConstraints({
      shipment,
      snapshot,
      lossProbability: mcA.lossProbability,
      medianConsumedLife: mcA.arrivalConsumedLife.p50,
      hasRoute: shipment.route.coordinates.length >= 2,
      isRescue: true,
      rescueSafetyInspected: params.rescueSafetyInspected,
    });

    scenarioE = {
      id: 'E',
      name: `Food Rescue (${Math.round(rescueFrac * 100)}%)`,
      description: `Donate ${rescuedKg} kg to nearby rescue partners after safety inspection; ${restKgE} kg continues to market.`,
      arrivalTime: arrivalTimeA,
      arrivalQualityIndex: mcA.arrivalQualityIndex,
      arrivalConsumedLife: mcA.arrivalConsumedLife,
      lossProbability: mcA.lossProbability,
      kgByBand: bandsE,
      expectedRevenueInr: revenueE,
      logisticsCostInr: logisticsE,
      energyKwh: energyKwhE,
      energyCostInr: energyCostE,
      emissionsProxyKgCo2e: Number(
        (energyKwhE * ASSUMPTIONS.economics.gridEmissionKgCo2ePerKwh).toFixed(2)
      ),
      storageCostInr: 0,
      expectedLossInr: Math.max(
        0,
        Math.round(restKgE * primaryMarket.modalPricePerKg - revenueE)
      ),
      netValueInr: revenueE - logisticsE - energyCostE,
      rescuedKg: constraintsE.feasible ? rescuedKg : 0,
      feasible: constraintsE.feasible,
      humanReviewRequired: constraintsE.humanReviewRequired,
      blockReasons: constraintsE.blockReasons,
      confidenceLabel,
      qiTrajectory: mcA.trajectory,
    };
  }

  return [scenarioA, scenarioB, scenarioC, scenarioD, scenarioE].filter(
    (item): item is ScenarioResult => item !== null
  );
}

/**
 * Early Intervention Window:
 * Re-runs only the best intervention scenario (B, C, D, or E) with start delays
 * 0, 15, 30, ... min until it becomes infeasible or loses its advantage over baseline.
 */
export function computeEarlyInterventionWindow(
  input: FutureEngineInput,
  preferredScenarioId?: ScenarioId
): EarlyInterventionResult {
  const initialScenarios = evaluateScenarios({ ...input, skipTrajectory: true });
  const baseline = initialScenarios[0];
  const feasibleInterventions = initialScenarios.filter(
    (s) => s.id !== 'A' && s.feasible
  );

  const targetId =
    preferredScenarioId && preferredScenarioId !== 'A'
      ? preferredScenarioId
      : (feasibleInterventions.sort((x, y) => y.netValueInr - x.netValueInr)[0]
          ?.id ?? 'B');

  const maxDelayMinutes = 360;
  const checks: {
    delayMinutes: number;
    feasible: boolean;
    lossProbability: number;
    netValueInr: number;
  }[] = [];

  let lastFeasibleDelay: number | null = null;

  for (let delay = 0; delay <= maxDelayMinutes; delay += 15) {
    const delayedResults = evaluateScenarios({
      ...input,
      interventionDelayMinutes: delay,
      mcRunsOverride: 60,
      scenarioFilter: [targetId],
      skipTrajectory: true,
    });
    const candidate = delayedResults.find((s) => s.id === targetId);
    if (!candidate) break;

    const stillAcceptable =
      candidate.feasible &&
      candidate.lossProbability <=
        ASSUMPTIONS.constraints.maxFreshSaleLossProbability &&
      (candidate.arrivalQualityIndex.p50 >=
        baseline.arrivalQualityIndex.p50 - 1 ||
        candidate.netValueInr >= baseline.netValueInr);

    checks.push({
      delayMinutes: delay,
      feasible: stillAcceptable,
      lossProbability: candidate.lossProbability,
      netValueInr: candidate.netValueInr,
    });

    if (stillAcceptable) {
      lastFeasibleDelay = delay;
    } else {
      break;
    }
  }

  if (lastFeasibleDelay === null) {
    return {
      evaluatedScenarioId: targetId,
      windowMinutes: 0,
      status: 'already_blocked',
      label: `Scenario ${targetId} is blocked at 0 min delay`,
      checks,
    };
  }

  if (lastFeasibleDelay >= maxDelayMinutes) {
    return {
      evaluatedScenarioId: targetId,
      windowMinutes: maxDelayMinutes,
      status: 'always_feasible',
      label: `Act within ${maxDelayMinutes}+ min (Scenario ${targetId} stays feasible)`,
      checks,
    };
  }

  return {
    evaluatedScenarioId: targetId,
    windowMinutes: lastFeasibleDelay,
    status: 'act_within',
    label: `Act within ${lastFeasibleDelay} min (Scenario ${targetId})`,
    checks,
  };
}

/**
 * Time Machine counterfactual simulation:
 * Branches from an earlier historical timestamp `branchSimTime` and applies a chosen
 * intervention from that historical state, comparing against what actually happened.
 */
export function runCounterfactualBranch(args: {
  shipment: Shipment;
  branchSimTime: string;
  currentSimTime: string;
  actionId: ScenarioId;
  params: ScenarioParams;
  primaryMarket: MarketPriceRecord;
  alternativeMarkets: MarketPriceRecord[];
  weatherData?: CorridorWeatherData;
  faultLevel?: 'Off' | 'Low' | 'High';
  actualContext?: {
    actualTimeline: SimulationTimeline;
    actualSnapshot: TwinSnapshot;
    actualBaselineResult: ScenarioResult;
  };
}): CounterfactualBranchResult {
  const {
    shipment,
    branchSimTime,
    currentSimTime,
    actionId,
    params,
    primaryMarket,
    alternativeMarkets,
    weatherData,
    faultLevel = 'Off',
    actualContext,
  } = args;

  // 1. Actual timeline up to currentSimTime + baseline scenario A projection
  const actualTimeline =
    actualContext?.actualTimeline ??
    simulate(shipment, shipment.seed, shipment.events, currentSimTime, {
      faultLevel,
      weatherData,
    });
  const actualBaselineResult =
    actualContext?.actualBaselineResult ??
    evaluateScenarios({
      shipment,
      timeline: actualTimeline,
      snapshot:
        actualContext?.actualSnapshot ??
        buildTwinSnapshot(shipment, actualTimeline, weatherData),
      primaryMarket,
      alternativeMarkets,
      params,
      weatherData,
      scenarioFilter: ['A'],
    })[0];

  // 2. Historical timeline only up to branchSimTime
  const branchTimeline = simulate(
    shipment,
    shipment.seed,
    shipment.events,
    branchSimTime,
    { faultLevel, weatherData }
  );
  const branchSnapshot = buildTwinSnapshot(
    shipment,
    branchTimeline,
    weatherData
  );
  const branchScenarios = evaluateScenarios({
    shipment,
    timeline: branchTimeline,
    snapshot: branchSnapshot,
    primaryMarket,
    alternativeMarkets,
    params,
    weatherData,
    scenarioFilter: [actionId],
  });

  const counterfactualResult =
    branchScenarios.find((s) => s.id === actionId) ?? branchScenarios[0];

  // Ensure trajectory starts cleanly from branch point
  const branchElapsedSteps = diffMinutes(branchSimTime, shipment.plannedDeparture);
  void branchElapsedSteps;

  return {
    branchSimTime,
    actionId,
    actionName: counterfactualResult.name,
    actualTimeline,
    actualBaselineResult,
    counterfactualResult: {
      ...counterfactualResult,
      qiTrajectory: [
        ...branchTimeline.steps
          .filter((_, idx) => idx % 6 === 0)
          .map((s) => ({
            simTime: s.simTime,
            p10: s.qualityIndex,
            p50: s.qualityIndex,
            p90: s.qualityIndex,
          })),
        ...counterfactualResult.qiTrajectory.slice(1),
      ],
    },
    disclaimer:
      'COUNTERFACTUAL SIMULATION — not proof of what would have happened.',
  };
}

// Keep unused import guard clean
void computeQualityIndex;
