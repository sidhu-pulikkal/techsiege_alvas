'use client';

import { useMemo, useState } from 'react';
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
  A: '#8FA3BF',
  B: '#28D7C0',
  C: '#4D9CFF',
  D: '#F5B942',
  E: '#FF8A4C',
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
  const marketSummary = resolveShipmentMarkets(
    shipment,
    pricesByShipment[shipment.id]
  );

  // Local Time Machine state (pure counterfactual exploration; never mutates live shipment)
  const totalElapsedMin = Math.max(
    5,
    Math.floor(diffMinutes(simTime, shipment.plannedDeparture) / 5) * 5
  );
  const [branchOffsetMin, setBranchOffsetMin] = useState<number>(() =>
    Math.max(0, Math.floor(totalElapsedMin / 2 / 5) * 5)
  );
  const [branchActionId, setBranchActionId] = useState<ScenarioId>('B');

  const { timeline, snapshot, scenarios, earlyWindow } = useMemo(() => {
    const tl = simulate(shipment, shipment.seed, shipment.events, simTime, {
      faultLevel,
      weatherData,
    });
    const snap = buildTwinSnapshot(shipment, tl, weatherData);
    const engineInput = {
      shipment,
      timeline: tl,
      snapshot: snap,
      primaryMarket: marketSummary.primaryMarket,
      alternativeMarkets: marketSummary.alternativeMarkets,
      params: scenarioParams,
      weatherData,
    };
    const results = evaluateScenarios(engineInput);
    const windowRes = computeEarlyInterventionWindow(engineInput);
    return {
      timeline: tl,
      snapshot: snap,
      scenarios: results,
      earlyWindow: windowRes,
    };
  }, [
    shipment,
    simTime,
    faultLevel,
    weatherData,
    marketSummary,
    scenarioParams,
  ]);

  const clampedBranchOffset = Math.min(totalElapsedMin, Math.max(0, branchOffsetMin));
  const branchSimTime = addMinutesISO(
    shipment.plannedDeparture,
    clampedBranchOffset
  );

  const counterfactual = useMemo(() => {
    return runCounterfactualBranch({
      shipment,
      branchSimTime,
      currentSimTime: simTime,
      actionId: branchActionId,
      params: scenarioParams,
      primaryMarket: marketSummary.primaryMarket,
      alternativeMarkets: marketSummary.alternativeMarkets,
      weatherData,
      faultLevel,
    });
  }, [
    shipment,
    branchSimTime,
    simTime,
    branchActionId,
    scenarioParams,
    marketSummary,
    weatherData,
    faultLevel,
  ]);

  const comparisonSeries = scenarios.map((sc) => ({
    name: `${sc.id}: ${sc.name}`,
    color: SCENARIO_COLORS[sc.id],
    dashed: !sc.feasible || sc.id === 'A',
    points: sc.qiTrajectory.map((pt) => ({
      simTime: pt.simTime,
      value: pt.p50,
    })),
  }));

  const timeMachineSeries = [
    {
      name: 'Actual Timeline + Baseline (A)',
      color: '#8FA3BF',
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
        branchSimTime
      )})`,
      color: '#28D7C0',
      points: counterfactual.counterfactualResult.qiTrajectory.map((pt) => ({
        simTime: pt.simTime,
        value: pt.p50,
      })),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-[#E6EEF8]">
              Food Future Engine — {shipment.id}
            </h1>
            <SourceBadge
              source="ESTIMATED"
              detail="200 seeded Monte Carlo runs per scenario"
            />
          </div>
          <p className="mt-1 text-sm text-[#8FA3BF]">
            Compare five simulated futures from the current twin snapshot (
            {commodity.name}, {shipment.quantityKg.toLocaleString('en-IN')} kg,
            QI {snapshot.qualityIndex.toFixed(1)}). All figures are model
            estimates and simulated outcomes.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveScreen('decision-centre')}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#28D7C0] px-3.5 py-2 text-xs font-semibold text-[#080D18] transition hover:bg-[#28D7C0]/90"
        >
          <span>Review in Decision Centre</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Early Intervention Window + Parameter Sliders */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="cg-card flex flex-col justify-between p-4">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-[#F5B942]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[#E6EEF8]">
                  Early Intervention Window
                </h2>
              </div>
              <SourceBadge source="ESTIMATED" />
            </div>
            <div className="mt-3 text-2xl font-bold text-[#28D7C0] cg-glow-teal">
              {earlyWindow.label}
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#8FA3BF]">
              Evaluated start delays in 15-min increments until the best
              feasible intervention exceeds safety constraints or loses its
              advantage over continuing baseline.
            </p>
          </div>

          <div className="mt-4 flex flex-wrap gap-1.5">
            {earlyWindow.checks.slice(0, 8).map((chk) => (
              <span
                key={chk.delayMinutes}
                className={`rounded border px-2 py-0.5 font-mono text-[10px] ${
                  chk.feasible
                    ? 'border-[#28D7C0]/30 bg-[#28D7C0]/10 text-[#28D7C0]'
                    : 'border-[#FF5470]/35 bg-[#FF5470]/15 text-[#FF5470]'
                }`}
              >
                +{chk.delayMinutes}m {chk.feasible ? 'OK' : 'FAIL'}
              </span>
            ))}
          </div>
        </div>

        <div className="cg-card p-4 xl:col-span-2">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <SlidersHorizontal
                className="h-4 w-4 text-[#4D9CFF]"
                aria-hidden="true"
              />
              <h2 className="text-sm font-semibold text-[#E6EEF8]">
                Editable Scenario Parameters
              </h2>
              <SourceBadge source="ASSUMED" />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setScenarioParams({ coldStorageSetpointC: commodity.setpointC })
                }
                className="rounded border border-white/10 px-2 py-1 text-[11px] text-[#8FA3BF] hover:text-[#E6EEF8]"
              >
                Match {commodity.name} Setpoint ({commodity.setpointC}°C)
              </button>
              <button
                type="button"
                onClick={resetScenarioParams}
                className="inline-flex items-center gap-1 rounded border border-white/10 px-2 py-1 text-[11px] text-[#8FA3BF] hover:text-[#E6EEF8]"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label
                htmlFor="fe-alt-market"
                className="mb-1 block font-medium text-[#8FA3BF]"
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
                className="w-full rounded-lg border border-white/[0.1] bg-[#080D18] px-2.5 py-1.5 text-xs text-[#E6EEF8]"
              >
                {marketSummary.alternativeMarkets.map((mkt, idx) => (
                  <option key={`${mkt.market}-${idx}`} value={idx}>
                    {mkt.market} (₹{mkt.modalPricePerKg}/kg)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="mb-1 flex justify-between text-[#8FA3BF]">
                <label htmlFor="fe-detour">Cold-Store Detour</label>
                <span className="font-mono text-[#E6EEF8]">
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
                className="w-full accent-[#4D9CFF]"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-[#8FA3BF]">
                <label htmlFor="fe-hold">Cold-Store Hold Duration</label>
                <span className="font-mono text-[#E6EEF8]">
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
                className="w-full accent-[#4D9CFF]"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-[#8FA3BF]">
                <label htmlFor="fe-setpoint">Cold-Store Setpoint</label>
                <span className="font-mono text-[#E6EEF8]">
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
                className="w-full accent-[#28D7C0]"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-[#8FA3BF]">
                <label htmlFor="fe-early-frac">Early Sale Fraction (D)</label>
                <span className="font-mono text-[#E6EEF8]">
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
                className="w-full accent-[#F5B942]"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-[#8FA3BF]">
                <label htmlFor="fe-rescue-frac">Food Rescue Fraction (E)</label>
                <span className="font-mono text-[#E6EEF8]">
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
                className="w-full accent-[#FF8A4C]"
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#E6EEF8]">
              <input
                type="checkbox"
                checked={scenarioParams.rescueSafetyInspected}
                onChange={(e) =>
                  setScenarioParams({ rescueSafetyInspected: e.target.checked })
                }
                className="h-4 w-4 rounded border-white/20 bg-[#080D18] accent-[#28D7C0]"
              />
              <ShieldCheck className="h-4 w-4 text-[#28D7C0]" />
              <span>
                Safety inspection by an authorised person completed (required
                for Scenario E rescue)
              </span>
            </label>
            <span className="text-[11px] text-[#8FA3BF]">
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
              className={`cg-card flex flex-col justify-between p-4 ${
                !sc.feasible
                  ? 'border-[#FF5470]/35 bg-[#1B1220]/70'
                  : sc.id === earlyWindow.evaluatedScenarioId
                    ? 'border-[#28D7C0]/35'
                    : ''
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md text-xs font-bold text-[#080D18]"
                    style={{ backgroundColor: SCENARIO_COLORS[sc.id] }}
                  >
                    {sc.id}
                  </span>
                  <StatusChip level={sc.feasible ? band : 'Blocked'} />
                </div>

                <h3 className="mt-2.5 text-sm font-semibold text-[#E6EEF8]">
                  {sc.name}
                </h3>
                <p className="mt-1 text-[11px] leading-relaxed text-[#8FA3BF]">
                  {sc.description}
                </p>

                {!sc.feasible && sc.blockReasons.length > 0 && (
                  <div className="mt-2.5 rounded-lg border border-[#FF5470]/35 bg-[#FF5470]/10 p-2 text-[11px] text-[#FF5470]">
                    {sc.blockReasons.map((reason) => (
                      <div key={reason}>• {reason}</div>
                    ))}
                  </div>
                )}

                {sc.humanReviewRequired && (
                  <div className="mt-2 rounded border border-[#F5B942]/35 bg-[#F5B942]/10 px-2 py-1 text-[10px] font-semibold text-[#F5B942]">
                    Human review required
                  </div>
                )}
              </div>

              <dl className="mt-4 space-y-1.5 border-t border-white/[0.06] pt-3 text-xs">
                <div className="flex justify-between">
                  <dt className="text-[#8FA3BF]">Net Value</dt>
                  <dd className="font-mono font-bold text-[#E6EEF8]">
                    ₹{sc.netValueInr.toLocaleString('en-IN')}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#8FA3BF]">Arrival QI P50</dt>
                  <dd className="font-mono text-[#28D7C0]">
                    {sc.arrivalQualityIndex.p50.toFixed(1)}{' '}
                    <span className="text-[10px] text-[#8FA3BF]">
                      ({sc.arrivalQualityIndex.p10.toFixed(0)}–
                      {sc.arrivalQualityIndex.p90.toFixed(0)})
                    </span>
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#8FA3BF]">Loss Prob.</dt>
                  <dd className="font-mono text-[#E6EEF8]">
                    {(sc.lossProbability * 100).toFixed(1)}%
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#8FA3BF]">Energy / Proxy</dt>
                  <dd className="font-mono text-[#E6EEF8]">
                    {sc.energyKwh} kWh ({sc.emissionsProxyKgCo2e} kg CO2e)
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#8FA3BF]">Rescued</dt>
                  <dd className="font-mono text-[#E6EEF8]">
                    {sc.rescuedKg} kg
                  </dd>
                </div>
              </dl>
            </div>
          );
        })}
      </div>

      {/* Overlaid QI Chart */}
      <div className="cg-card p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-[#28D7C0]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#E6EEF8]">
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
      <div className="cg-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
          <h2 className="text-sm font-semibold text-[#E6EEF8]">
            Scenario Outcomes Breakdown (Simulated Outcomes &amp; Model Estimates)
          </h2>
          <SourceBadge source="ESTIMATED" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/[0.06] bg-[#0C1729] text-[11px] uppercase tracking-wider text-[#8FA3BF]">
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
            <tbody className="divide-y divide-white/[0.05]">
              {scenarios.map((sc) => (
                <tr key={sc.id} className="hover:bg-[#16243E]/35">
                  <td className="px-3 py-2.5 font-medium text-[#E6EEF8]">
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
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[#E6EEF8]">
                    {formatISTTimeOnly(sc.arrivalTime)} IST
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[#E6EEF8]">
                    {sc.arrivalQualityIndex.p10.toFixed(0)} /{' '}
                    <span className="text-[#28D7C0]">
                      {sc.arrivalQualityIndex.p50.toFixed(1)}
                    </span>{' '}
                    / {sc.arrivalQualityIndex.p90.toFixed(0)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[#E6EEF8]">
                    {(sc.lossProbability * 100).toFixed(1)}%
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-[11px] text-[#8FA3BF]">
                    G:{sc.kgByBand.Good} W:{sc.kgByBand.Watch} R:
                    {sc.kgByBand['At risk']} C:{sc.kgByBand.Critical} L:
                    {sc.kgByBand.Loss}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[#E6EEF8]">
                    ₹{sc.expectedRevenueInr.toLocaleString('en-IN')}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[#8FA3BF]">
                    ₹{sc.logisticsCostInr.toLocaleString('en-IN')}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[#8FA3BF]">
                    {sc.energyKwh} kWh (₹{sc.energyCostInr})
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[#8FA3BF]">
                    ₹{sc.storageCostInr.toLocaleString('en-IN')}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[#FF8A4C]">
                    ₹{sc.expectedLossInr.toLocaleString('en-IN')}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono font-bold text-[#28D7C0]">
                    ₹{sc.netValueInr.toLocaleString('en-IN')}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[#E6EEF8]">
                    {sc.rescuedKg} kg
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Time Machine (Counterfactual Simulation) */}
      <div className="cg-card space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[#4D9CFF]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#E6EEF8]">
              Time Machine — Branch Past Decisions
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#F5B942]/40 bg-[#F5B942]/12 px-2.5 py-1 text-[11px] font-semibold text-[#F5B942]">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            {counterfactual.disclaimer}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <div className="mb-1 flex justify-between text-xs text-[#8FA3BF]">
              <label htmlFor="tm-slider">
                Branch Point Over Shipment Past ({timeline.steps.length} steps)
              </label>
              <span className="font-mono text-[#E6EEF8]">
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
              className="w-full accent-[#4D9CFF]"
            />
          </div>

          <div>
            <label
              htmlFor="tm-action"
              className="mb-1 block text-xs text-[#8FA3BF]"
            >
              Counterfactual Action Applied at Branch Point
            </label>
            <select
              id="tm-action"
              value={branchActionId}
              onChange={(e) => setBranchActionId(e.target.value as ScenarioId)}
              className="w-full rounded-lg border border-white/[0.1] bg-[#080D18] px-3 py-1.5 text-xs text-[#E6EEF8]"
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

          <div className="space-y-3 rounded-xl border border-white/[0.06] bg-[#0C1729] p-4 text-xs">
            <div className="font-semibold text-[#E6EEF8]">
              Counterfactual vs Actual Outcome
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/[0.06] text-[10px] uppercase text-[#8FA3BF]">
                <tr>
                  <th className="py-1.5">Metric</th>
                  <th className="py-1.5">Actual (A)</th>
                  <th className="py-1.5">Branch ({counterfactual.actionId})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05] font-mono">
                <tr>
                  <td className="py-2 font-sans text-[#8FA3BF]">Arrival QI P50</td>
                  <td className="py-2 text-[#E6EEF8]">
                    {counterfactual.actualBaselineResult.arrivalQualityIndex.p50.toFixed(
                      1
                    )}
                  </td>
                  <td className="py-2 text-[#28D7C0]">
                    {counterfactual.counterfactualResult.arrivalQualityIndex.p50.toFixed(
                      1
                    )}
                  </td>
                </tr>
                <tr>
                  <td className="py-2 font-sans text-[#8FA3BF]">Net Value</td>
                  <td className="py-2 text-[#E6EEF8]">
                    ₹
                    {counterfactual.actualBaselineResult.netValueInr.toLocaleString(
                      'en-IN'
                    )}
                  </td>
                  <td className="py-2 text-[#28D7C0]">
                    ₹
                    {counterfactual.counterfactualResult.netValueInr.toLocaleString(
                      'en-IN'
                    )}
                  </td>
                </tr>
                <tr>
                  <td className="py-2 font-sans text-[#8FA3BF]">Loss Prob.</td>
                  <td className="py-2 text-[#E6EEF8]">
                    {(
                      counterfactual.actualBaselineResult.lossProbability * 100
                    ).toFixed(1)}
                    %
                  </td>
                  <td className="py-2 text-[#28D7C0]">
                    {(
                      counterfactual.counterfactualResult.lossProbability * 100
                    ).toFixed(1)}
                    %
                  </td>
                </tr>
                <tr>
                  <td className="py-2 font-sans text-[#8FA3BF]">Energy</td>
                  <td className="py-2 text-[#E6EEF8]">
                    {counterfactual.actualBaselineResult.energyKwh} kWh
                  </td>
                  <td className="py-2 text-[#28D7C0]">
                    {counterfactual.counterfactualResult.energyKwh} kWh
                  </td>
                </tr>
              </tbody>
            </table>
            <p className="text-[11px] leading-relaxed text-[#8FA3BF]">
              {counterfactual.disclaimer}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
