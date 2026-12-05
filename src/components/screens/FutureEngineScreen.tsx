'use client';

import { useDeferredValue, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  GitBranch,
  History,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { ASSUMPTIONS } from '@/config/assumptions';
import { COMMODITIES } from '@/config/commodities';
import { ComparisonChart } from '@/components/charts/ComparisonChart';
import { SourceBadge } from '@/components/common/SourceBadge';
import { StatusChip } from '@/components/common/StatusChip';
import {
  computeEarlyInterventionWindow,
  evaluateScenarios,
  runCounterfactualBranch,
} from '@/lib/futureEngine';
import { resolveShipmentMarkets } from '@/lib/markets';
import { classifyRiskBand } from '@/lib/shelfLife';
import { simulate } from '@/lib/simulator';
import { addMinutesISO, diffMinutes, formatISTTimeOnly } from '@/lib/time';
import { buildTwinSnapshot } from '@/lib/twin';
import { ScenarioId } from '@/lib/types';
import { useChillGuardStore } from '@/store/useChillGuardStore';

const SCENARIO_COLORS: Record<ScenarioId, string> = {
  A: '#627075',
  B: '#1F5C66',
  C: '#3E667D',
  D: '#9A6700',
  E: '#B94A22',
};

export function FutureEngineScreen() {
  const shipments = useChillGuardStore((s) => s.shipments);
  const selectedShipmentId = useChillGuardStore((s) => s.selectedShipmentId);
  const simTime = useChillGuardStore((s) => s.simTime);
  const faultLevel = useChillGuardStore((s) => s.faultLevel);
  const weatherByShipment = useChillGuardStore((s) => s.weatherByShipment);
  const pricesByShipment = useChillGuardStore((s) => s.pricesByShipment);
  const scenarioParams = useChillGuardStore((s) => s.scenarioParams);

  const setScenarioParams = useChillGuardStore((s) => s.setScenarioParams);
  const resetScenarioParams = useChillGuardStore((s) => s.resetScenarioParams);
  const setActiveScreen = useChillGuardStore((s) => s.setActiveScreen);

  const shipment =
    shipments.find((s) => s.id === selectedShipmentId) ?? shipments[0];
  const commodity = COMMODITIES[shipment.commodityId];
  const weatherData = weatherByShipment[shipment.id];
  const priceBundle = pricesByShipment[shipment.id];
  const marketSummary = useMemo(
    () => resolveShipmentMarkets(shipment, priceBundle),
    [shipment, priceBundle]
  );

  // Align simulation step bucket (5-min step) so 1x Play sub-step ticks don't re-run Monte Carlo
  const simStepCount = Math.max(
    0,
    Math.floor(
      diffMinutes(simTime, shipment.plannedDeparture) / ASSUMPTIONS.stepMinutes
    )
  );
  const effectiveSimTime = useMemo(
    () =>
      addMinutesISO(
        shipment.plannedDeparture,
        simStepCount * ASSUMPTIONS.stepMinutes
      ),
    [shipment.plannedDeparture, simStepCount]
  );

  // Local Time Machine state (pure counterfactual exploration; never mutates live shipment)
  const totalElapsedMin = Math.max(5, simStepCount * ASSUMPTIONS.stepMinutes);
  const [branchOffsetMin, setBranchOffsetMin] = useState<number>(() =>
    Math.max(0, Math.floor(totalElapsedMin / 2 / 5) * 5)
  );
  const [branchActionId, setBranchActionId] = useState<ScenarioId>('B');

  const deferredParams = useDeferredValue(scenarioParams);
  const clampedBranchOffset = Math.min(totalElapsedMin, Math.max(0, branchOffsetMin));
  const deferredBranchOffset = useDeferredValue(clampedBranchOffset);
  const deferredBranchActionId = useDeferredValue(branchActionId);

  const { timeline, snapshot } = useMemo(() => {
    const tl = simulate(
      shipment,
      shipment.seed,
      shipment.events,
      effectiveSimTime,
      { faultLevel, weatherData }
    );
    const snap = buildTwinSnapshot(shipment, tl, weatherData);
    return { timeline: tl, snapshot: snap };
  }, [shipment, effectiveSimTime, faultLevel, weatherData]);

  const { scenarios, earlyWindow } = useMemo(() => {
    const engineInput = {
      shipment,
      timeline,
      snapshot,
      primaryMarket: marketSummary.primaryMarket,
      alternativeMarkets: marketSummary.alternativeMarkets,
      params: deferredParams,
      weatherData,
    };
    return {
      scenarios: evaluateScenarios(engineInput),
      earlyWindow: computeEarlyInterventionWindow(engineInput),
    };
  }, [
    shipment,
    timeline,
    snapshot,
    marketSummary,
    deferredParams,
    weatherData,
  ]);

  const branchSimTime = addMinutesISO(
    shipment.plannedDeparture,
    clampedBranchOffset
  );
  const deferredBranchSimTime = addMinutesISO(
    shipment.plannedDeparture,
    deferredBranchOffset
  );

  const counterfactual = useMemo(() => {
    return runCounterfactualBranch({
      shipment,
      branchSimTime: deferredBranchSimTime,
      currentSimTime: effectiveSimTime,
      actionId: deferredBranchActionId,
      params: deferredParams,
      primaryMarket: marketSummary.primaryMarket,
      alternativeMarkets: marketSummary.alternativeMarkets,
      weatherData,
      faultLevel,
      actualContext: {
        actualTimeline: timeline,
        actualSnapshot: snapshot,
        actualBaselineResult: scenarios[0],
      },
    });
  }, [
    shipment,
    deferredBranchSimTime,
    effectiveSimTime,
    deferredBranchActionId,
    deferredParams,
    marketSummary,
    weatherData,
    faultLevel,
    timeline,
    snapshot,
    scenarios,
  ]);

  const comparisonSeries = useMemo(
    () =>
      scenarios.map((sc) => ({
        name: `${sc.id}: ${sc.name}`,
        color: SCENARIO_COLORS[sc.id],
        dashed: !sc.feasible || sc.id === 'A',
        points: sc.qiTrajectory.map((pt) => ({
          simTime: pt.simTime,
          value: pt.p50,
        })),
      })),
    [scenarios]
  );

  const timeMachineSeries = useMemo(
    () => [
      {
        name: 'Actual Timeline + Baseline (A)',
        color: '#627075',
        dashed: true,
        points: [
          ...counterfactual.actualTimeline.steps
            .filter((_, i) => i % 6 === 0)
            .map((s) => ({ simTime: s.simTime, value: s.qualityIndex })),
          ...counterfactual.actualBaselineResult.qiTrajectory
            .slice(1)
            .map((pt) => ({ simTime: pt.simTime, value: pt.p50 })),
        ],
      },
      {
        name: `Counterfactual Branch (${counterfactual.actionId} from ${formatISTTimeOnly(
          counterfactual.branchSimTime
        )})`,
        color: '#1F5C66',
        points: counterfactual.counterfactualResult.qiTrajectory.map((pt) => ({
          simTime: pt.simTime,
          value: pt.p50,
        })),
      },
    ],
    [counterfactual]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-[#1B2326]">
              Food Future Engine — {shipment.id}
            </h1>
            <SourceBadge
              source="ESTIMATED"
              detail="200 seeded Monte Carlo runs per scenario"
            />
          </div>
          <p className="tabular-nums mt-1 text-sm text-[#627075]">
            Compare five simulated futures from the current twin snapshot (
            {commodity.name}, {shipment.quantityKg.toLocaleString('en-IN')} kg,
            QI {snapshot.qualityIndex.toFixed(1)}). All figures are model
            estimates and simulated outcomes.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveScreen('decision-centre')}
          className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#1F5C66] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#153F46] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66]"
        >
          <span>Review in Decision Centre</span>
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      {/* Early Intervention Window + Parameter Sliders */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="cg-panel flex flex-col justify-between p-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-[#9A6700]" strokeWidth={1.75} aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[#1B2326]">
                  Early Intervention Window
                </h2>
              </div>
              <SourceBadge source="ESTIMATED" />
            </div>
            <div className="tabular-nums mt-3 text-2xl font-semibold text-[#1F5C66]">
              {earlyWindow.label}
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#627075]">
              Evaluated start delays in 15-min increments until the best
              feasible intervention exceeds safety constraints or loses its
              advantage over continuing baseline.
            </p>
          </div>

          <div className="mt-4 flex flex-wrap gap-1.5">
            {earlyWindow.checks.slice(0, 8).map((chk) => (
              <span
                key={chk.delayMinutes}
                className={`tabular-nums rounded border px-2 py-0.5 font-mono text-[10px] font-medium ${
                  chk.feasible
                    ? 'border-[#B6DFCD] bg-[#E8F5EE] text-[#175B3E]'
                    : 'border-[#E8BDC5] bg-[#FBECEF] text-[#9F1D35]'
                }`}
              >
                +{chk.delayMinutes}m {chk.feasible ? 'OK' : 'FAIL'}
              </span>
            ))}
          </div>
        </div>

        <div className="cg-panel p-4 xl:col-span-2">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <SlidersHorizontal
                className="h-4 w-4 text-[#3E667D]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <h2 className="text-sm font-semibold text-[#1B2326]">
                Editable Scenario Parameters
              </h2>
              <SourceBadge source="ASSUMED" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setScenarioParams({ coldStorageSetpointC: commodity.setpointC })
                }
                className="h-8 rounded-md border border-[#DDE4E5] bg-white px-2.5 text-[11px] font-medium text-[#1B2326] transition-colors hover:bg-[#F5F7F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66]"
              >
                Match {commodity.name} Setpoint ({commodity.setpointC}°C)
              </button>
              <button
                type="button"
                onClick={resetScenarioParams}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-[#DDE4E5] bg-white px-2.5 text-[11px] font-medium text-[#4B585C] transition-colors hover:bg-[#F5F7F7] hover:text-[#1B2326] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66]"
              >
                <RotateCcw className="h-3 w-3" strokeWidth={1.75} />
                <span>Reset</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label
                htmlFor="fe-alt-market"
                className="mb-1 block font-medium text-[#4B585C]"
              >
                Alternative Market (Scenarios B &amp; D)
              </label>
              <select
                id="fe-alt-market"
                value={scenarioParams.rerouteMarketIndex}
                onChange={(e) =>
                  setScenarioParams({
                    rerouteMarketIndex: Number(e.target.value),
                  })
                }
                className="h-9 w-full rounded-md border border-[#CBD5D7] bg-white px-2.5 text-xs text-[#1B2326] focus:border-[#1F5C66] focus:outline-none focus:ring-2 focus:ring-[#1F5C66]/20"
              >
                {marketSummary.alternativeMarkets.map((mkt, idx) => (
                  <option key={`${mkt.market}-${idx}`} value={idx}>
                    {mkt.market} (₹{mkt.modalPricePerKg}/kg)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="mb-1 flex justify-between text-[#4B585C]">
                <label htmlFor="fe-detour" className="font-medium">
                  Cold-Store Detour
                </label>
                <span className="tabular-nums font-mono font-semibold text-[#1B2326]">
                  {scenarioParams.coldStorageDetourMinutes} min
                </span>
              </div>
              <input
                id="fe-detour"
                type="range"
                min={15}
                max={120}
                step={5}
                value={scenarioParams.coldStorageDetourMinutes}
                onChange={(e) =>
                  setScenarioParams({
                    coldStorageDetourMinutes: Number(e.target.value),
                  })
                }
                className="w-full accent-[#1F5C66]"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-[#4B585C]">
                <label htmlFor="fe-hold" className="font-medium">
                  Cold-Store Hold Duration
                </label>
                <span className="tabular-nums font-mono font-semibold text-[#1B2326]">
                  {scenarioParams.coldStorageHoldHours} h
                </span>
              </div>
              <input
                id="fe-hold"
                type="range"
                min={2}
                max={48}
                step={2}
                value={scenarioParams.coldStorageHoldHours}
                onChange={(e) =>
                  setScenarioParams({
                    coldStorageHoldHours: Number(e.target.value),
                  })
                }
                className="w-full accent-[#1F5C66]"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-[#4B585C]">
                <label htmlFor="fe-setpoint" className="font-medium">
                  Cold-Store Setpoint
                </label>
                <span className="tabular-nums font-mono font-semibold text-[#1B2326]">
                  {scenarioParams.coldStorageSetpointC}°C
                </span>
              </div>
              <input
                id="fe-setpoint"
                type="range"
                min={0}
                max={20}
                step={1}
                value={scenarioParams.coldStorageSetpointC}
                onChange={(e) =>
                  setScenarioParams({
                    coldStorageSetpointC: Number(e.target.value),
                  })
                }
                className="w-full accent-[#1F5C66]"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-[#4B585C]">
                <label htmlFor="fe-early-frac" className="font-medium">
                  Early Sale Fraction (D)
                </label>
                <span className="tabular-nums font-mono font-semibold text-[#1B2326]">
                  {Math.round(scenarioParams.earlySaleFraction * 100)}%
                </span>
              </div>
              <input
                id="fe-early-frac"
                type="range"
                min={10}
                max={80}
                step={5}
                value={Math.round(scenarioParams.earlySaleFraction * 100)}
                onChange={(e) =>
                  setScenarioParams({
                    earlySaleFraction: Number(e.target.value) / 100,
                  })
                }
                className="w-full accent-[#1F5C66]"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-[#4B585C]">
                <label htmlFor="fe-rescue-frac" className="font-medium">
                  Food Rescue Fraction (E)
                </label>
                <span className="tabular-nums font-mono font-semibold text-[#1B2326]">
                  {Math.round(scenarioParams.rescueFraction * 100)}%
                </span>
              </div>
              <input
                id="fe-rescue-frac"
                type="range"
                min={10}
                max={60}
                step={5}
                value={Math.round(scenarioParams.rescueFraction * 100)}
                onChange={(e) =>
                  setScenarioParams({
                    rescueFraction: Number(e.target.value) / 100,
                  })
                }
                className="w-full accent-[#1F5C66]"
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#DDE4E5] pt-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#1B2326]">
              <input
                type="checkbox"
                checked={scenarioParams.rescueSafetyInspected}
                onChange={(e) =>
                  setScenarioParams({ rescueSafetyInspected: e.target.checked })
                }
                className="h-4 w-4 rounded border-[#CBD5D7] accent-[#1F5C66]"
              />
              <ShieldCheck className="h-4 w-4 text-[#1F7A54]" strokeWidth={1.75} />
              <span>
                Safety inspection by an authorised person completed (required
                for Scenario E rescue)
              </span>
            </label>
            <span className="text-[11px] text-[#627075]">
              Confidence: {scenarios[0]?.confidenceLabel}
            </span>
          </div>
        </div>
      </div>

      {/* Side-by-Side Scenario Cards A-E */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
        {scenarios.map((sc) => {
          const band = classifyRiskBand(sc.arrivalQualityIndex.p50);
          return (
            <div
              key={sc.id}
              className={`cg-panel flex flex-col justify-between p-4 ${
                !sc.feasible
                  ? 'border-[#E8BDC5] bg-[#FDF7F8]'
                  : sc.id === earlyWindow.evaluatedScenarioId
                    ? 'border-[#1F5C66] ring-1 ring-[#1F5C66]/20'
                    : ''
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="inline-flex h-6 w-6 items-center justify-center rounded text-xs font-bold text-white"
                    style={{ backgroundColor: SCENARIO_COLORS[sc.id] }}
                  >
                    {sc.id}
                  </span>
                  <StatusChip level={sc.feasible ? band : 'Blocked'} />
                </div>

                <h3 className="mt-2.5 text-sm font-semibold text-[#1B2326]">
                  {sc.name}
                </h3>
                <p className="mt-1 text-[11px] leading-relaxed text-[#627075]">
                  {sc.description}
                </p>

                {!sc.feasible && sc.blockReasons.length > 0 && (
                  <div className="mt-2.5 rounded-md border border-[#E8BDC5] bg-[#FBECEF] p-2 text-[11px] text-[#9F1D35]">
                    {sc.blockReasons.map((reason) => (
                      <div key={reason}>• {reason}</div>
                    ))}
                  </div>
                )}

                {sc.humanReviewRequired && (
                  <div className="mt-2 rounded border border-[#E6D4A6] bg-[#FBF5E4] px-2 py-1 text-[10px] font-semibold text-[#9A6700]">
                    Human review required
                  </div>
                )}
              </div>

              <dl className="tabular-nums mt-4 space-y-1.5 border-t border-[#DDE4E5] pt-3 text-xs">
                <div className="flex justify-between">
                  <dt className="text-[#627075]">Net Value</dt>
                  <dd className="font-mono font-semibold text-[#1B2326]">
                    ₹{sc.netValueInr.toLocaleString('en-IN')}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#627075]">Arrival QI P50</dt>
                  <dd className="font-mono font-medium text-[#1F5C66]">
                    {sc.arrivalQualityIndex.p50.toFixed(1)}{' '}
                    <span className="text-[10px] text-[#627075]">
                      ({sc.arrivalQualityIndex.p10.toFixed(0)}–
                      {sc.arrivalQualityIndex.p90.toFixed(0)})
                    </span>
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#627075]">Loss Prob.</dt>
                  <dd className="font-mono text-[#1B2326]">
                    {(sc.lossProbability * 100).toFixed(1)}%
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#627075]">Energy / Proxy</dt>
                  <dd className="font-mono text-[#1B2326]">
                    {sc.energyKwh} kWh ({sc.emissionsProxyKgCo2e} kg CO2e)
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#627075]">Rescued</dt>
                  <dd className="font-mono text-[#1B2326]">
                    {sc.rescuedKg} kg
                  </dd>
                </div>
              </dl>
            </div>
          );
        })}
      </div>

      {/* Overlaid QI Chart */}
      <div className="cg-panel p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-[#1F5C66]" strokeWidth={1.75} aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#1B2326]">
              Overlaid Quality Index Projections (Scenarios A–E)
            </h2>
          </div>
          <SourceBadge
            source="ESTIMATED"
            detail="Median P50 trajectories (model estimate)"
          />
        </div>
        <ComparisonChart series={comparisonSeries} height="310px" />
      </div>

      {/* Full Outcomes Comparison Table */}
      <div className="cg-panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDE4E5] bg-[#F5F7F7]/70 px-4 py-3">
          <h2 className="text-sm font-semibold text-[#1B2326]">
            Scenario Outcomes Breakdown (Simulated Outcomes &amp; Model Estimates)
          </h2>
          <SourceBadge source="ESTIMATED" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#DDE4E5] bg-[#F5F7F7] text-[11px] font-semibold uppercase tracking-wider text-[#627075]">
              <tr>
                <th className="px-3 py-2.5">Scenario</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Arrival (IST)</th>
                <th className="px-3 py-2.5">QI P10/P50/P90</th>
                <th className="px-3 py-2.5">Loss Prob</th>
                <th className="px-3 py-2.5">Kg by Band</th>
                <th className="px-3 py-2.5">Revenue</th>
                <th className="px-3 py-2.5">Logistics</th>
                <th className="px-3 py-2.5">Energy</th>
                <th className="px-3 py-2.5">Storage</th>
                <th className="px-3 py-2.5">Exp. Loss</th>
                <th className="px-3 py-2.5">Net Value</th>
                <th className="px-3 py-2.5">Rescued</th>
              </tr>
            </thead>
            <tbody className="tabular-nums divide-y divide-[#DDE4E5]">
              {scenarios.map((sc) => (
                <tr key={sc.id} className="transition-colors hover:bg-[#F5F7F7]">
                  <td className="px-3 py-2.5 font-medium text-[#1B2326]">
                    {sc.id}: {sc.name}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    <StatusChip
                      level={
                        sc.feasible
                          ? classifyRiskBand(sc.arrivalQualityIndex.p50)
                          : 'Blocked'
                      }
                    />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[#1B2326]">
                    {formatISTTimeOnly(sc.arrivalTime)} IST
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[#1B2326]">
                    {sc.arrivalQualityIndex.p10.toFixed(0)} /{' '}
                    <span className="font-semibold text-[#1F5C66]">
                      {sc.arrivalQualityIndex.p50.toFixed(1)}
                    </span>{' '}
                    / {sc.arrivalQualityIndex.p90.toFixed(0)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[#1B2326]">
                    {(sc.lossProbability * 100).toFixed(1)}%
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-[11px] text-[#627075]">
                    G:{sc.kgByBand.Good} W:{sc.kgByBand.Watch} R:
                    {sc.kgByBand['At risk']} C:{sc.kgByBand.Critical} L:
                    {sc.kgByBand.Loss}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[#1B2326]">
                    ₹{sc.expectedRevenueInr.toLocaleString('en-IN')}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[#627075]">
                    ₹{sc.logisticsCostInr.toLocaleString('en-IN')}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[#627075]">
                    {sc.energyKwh} kWh (₹{sc.energyCostInr})
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[#627075]">
                    ₹{sc.storageCostInr.toLocaleString('en-IN')}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[#C05621]">
                    ₹{sc.expectedLossInr.toLocaleString('en-IN')}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono font-semibold text-[#1F5C66]">
                    ₹{sc.netValueInr.toLocaleString('en-IN')}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[#1B2326]">
                    {sc.rescuedKg} kg
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Time Machine (Counterfactual Simulation) */}
      <div className="cg-panel space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[#3E667D]" strokeWidth={1.75} aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#1B2326]">
              Time Machine — Branch Past Decisions
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E6D4A6] bg-[#FBF5E4] px-2.5 py-1 text-[11px] font-semibold text-[#9A6700]">
            <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            {counterfactual.disclaimer}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <div className="mb-1 flex justify-between text-xs text-[#4B585C]">
              <label htmlFor="tm-slider" className="font-medium">
                Branch Point Over Shipment Past ({timeline.steps.length} steps)
              </label>
              <span className="tabular-nums font-mono font-semibold text-[#1B2326]">
                {formatISTTimeOnly(branchSimTime)} IST (+{clampedBranchOffset}m)
              </span>
            </div>
            <input
              id="tm-slider"
              type="range"
              min={0}
              max={totalElapsedMin}
              step={5}
              value={clampedBranchOffset}
              onChange={(e) => setBranchOffsetMin(Number(e.target.value))}
              className="w-full accent-[#1F5C66]"
            />
          </div>

          <div>
            <label
              htmlFor="tm-action"
              className="mb-1 block text-xs font-medium text-[#4B585C]"
            >
              Counterfactual Action Applied at Branch Point
            </label>
            <select
              id="tm-action"
              value={branchActionId}
              onChange={(e) => setBranchActionId(e.target.value as ScenarioId)}
              className="h-9 w-full rounded-md border border-[#CBD5D7] bg-white px-3 text-xs text-[#1B2326] focus:border-[#1F5C66] focus:outline-none focus:ring-2 focus:ring-[#1F5C66]/20"
            >
              <option value="B">B — Reroute to Alternative Market</option>
              <option value="C">C — Cold-Storage Transfer</option>
              <option value="D">D — Early Partial Sale</option>
              <option value="E">E — Food Rescue Allocation</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <ComparisonChart series={timeMachineSeries} height="260px" />
          </div>

          <div className="space-y-3 rounded-md border border-[#DDE4E5] bg-[#F5F7F7] p-4 text-xs">
            <div className="font-semibold text-[#1B2326]">
              Counterfactual vs Actual Outcome
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DDE4E5] text-[10px] font-semibold uppercase text-[#627075]">
                <tr>
                  <th className="py-1.5">Metric</th>
                  <th className="py-1.5">Actual (A)</th>
                  <th className="py-1.5">Branch ({counterfactual.actionId})</th>
                </tr>
              </thead>
              <tbody className="tabular-nums divide-y divide-[#DDE4E5] font-mono">
                <tr>
                  <td className="py-2 font-sans text-[#627075]">Arrival QI P50</td>
                  <td className="py-2 text-[#1B2326]">
                    {counterfactual.actualBaselineResult.arrivalQualityIndex.p50.toFixed(
                      1
                    )}
                  </td>
                  <td className="py-2 font-semibold text-[#1F5C66]">
                    {counterfactual.counterfactualResult.arrivalQualityIndex.p50.toFixed(
                      1
                    )}
                  </td>
                </tr>
                <tr>
                  <td className="py-2 font-sans text-[#627075]">Net Value</td>
                  <td className="py-2 text-[#1B2326]">
                    ₹
                    {counterfactual.actualBaselineResult.netValueInr.toLocaleString(
                      'en-IN'
                    )}
                  </td>
                  <td className="py-2 font-semibold text-[#1F5C66]">
                    ₹
                    {counterfactual.counterfactualResult.netValueInr.toLocaleString(
                      'en-IN'
                    )}
                  </td>
                </tr>
                <tr>
                  <td className="py-2 font-sans text-[#627075]">Loss Prob.</td>
                  <td className="py-2 text-[#1B2326]">
                    {(
                      counterfactual.actualBaselineResult.lossProbability * 100
                    ).toFixed(1)}
                    %
                  </td>
                  <td className="py-2 font-semibold text-[#1F5C66]">
                    {(
                      counterfactual.counterfactualResult.lossProbability * 100
                    ).toFixed(1)}
                    %
                  </td>
                </tr>
                <tr>
                  <td className="py-2 font-sans text-[#627075]">Energy</td>
                  <td className="py-2 text-[#1B2326]">
                    {counterfactual.actualBaselineResult.energyKwh} kWh
                  </td>
                  <td className="py-2 font-semibold text-[#1F5C66]">
                    {counterfactual.counterfactualResult.energyKwh} kWh
                  </td>
                </tr>
              </tbody>
            </table>
            <p className="text-[11px] leading-relaxed text-[#627075]">
              {counterfactual.disclaimer}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
