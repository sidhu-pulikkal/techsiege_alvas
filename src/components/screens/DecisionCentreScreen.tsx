'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Ban,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  RotateCcw,
  Scale,
  XCircle,
} from 'lucide-react';
import { ASSUMPTIONS } from '@/config/assumptions';
import { COMMODITIES } from '@/config/commodities';
import { ApprovalDialog } from '@/components/common/ApprovalDialog';
import { SourceBadge } from '@/components/common/SourceBadge';
import { StatusChip } from '@/components/common/StatusChip';
import { runAgentNegotiation } from '@/lib/agents';
import { standardHumanChecks } from '@/lib/agents/shared';
import { evaluateScenarios } from '@/lib/futureEngine';
import { resolveShipmentMarkets } from '@/lib/markets';
import { rankScenarios } from '@/lib/optimiser';
import { classifyRiskBand } from '@/lib/shelfLife';
import { simulate } from '@/lib/simulator';
import { addMinutesISO, diffMinutes, formatISTClock } from '@/lib/time';
import { buildTwinSnapshot } from '@/lib/twin';
import { ScenarioResult } from '@/lib/types';
import { useChillGuardStore } from '@/store/useChillGuardStore';

export function DecisionCentreScreen() {
  const shipments = useChillGuardStore((s) => s.shipments);
  const selectedShipmentId = useChillGuardStore((s) => s.selectedShipmentId);
  const simTime = useChillGuardStore((s) => s.simTime);
  const faultLevel = useChillGuardStore((s) => s.faultLevel);
  const weatherByShipment = useChillGuardStore((s) => s.weatherByShipment);
  const pricesByShipment = useChillGuardStore((s) => s.pricesByShipment);
  const scenarioParams = useChillGuardStore((s) => s.scenarioParams);
  const weights = useChillGuardStore((s) => s.weights);
  const auditLog = useChillGuardStore((s) => s.auditLog);

  const setWeights = useChillGuardStore((s) => s.setWeights);
  const resetWeights = useChillGuardStore((s) => s.resetWeights);
  const setScenarioParams = useChillGuardStore((s) => s.setScenarioParams);
  const setActiveScreen = useChillGuardStore((s) => s.setActiveScreen);

  const [activeRound, setActiveRound] = useState<1 | 2>(2);
  const [dialogState, setDialogState] = useState<{
    open: boolean;
    mode: 'approved' | 'rejected';
    scenario: ScenarioResult | null;
  }>({ open: false, mode: 'approved', scenario: null });
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  const shipment =
    shipments.find((s) => s.id === selectedShipmentId) ?? shipments[0];
  const commodity = COMMODITIES[shipment.commodityId];
  const weatherData = weatherByShipment[shipment.id];
  const priceBundle = pricesByShipment[shipment.id];
  const marketSummary = useMemo(
    () => resolveShipmentMarkets(shipment, priceBundle),
    [shipment, priceBundle]
  );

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

  const { snapshot, scenarios } = useMemo(() => {
    const tl = simulate(
      shipment,
      shipment.seed,
      shipment.events,
      effectiveSimTime,
      { faultLevel, weatherData }
    );
    const snap = buildTwinSnapshot(shipment, tl, weatherData);
    const scList = evaluateScenarios({
      shipment,
      timeline: tl,
      snapshot: snap,
      primaryMarket: marketSummary.primaryMarket,
      alternativeMarkets: marketSummary.alternativeMarkets,
      params: scenarioParams,
      weatherData,
    });
    return { snapshot: snap, scenarios: scList };
  }, [
    shipment,
    effectiveSimTime,
    faultLevel,
    weatherData,
    marketSummary,
    scenarioParams,
  ]);

  const { optimiserOut, negotiation } = useMemo(() => {
    const opt = rankScenarios(scenarios, weights);
    const neg = runAgentNegotiation(
      snapshot,
      scenarios,
      weights,
      scenarioParams.coldStorageDetourMinutes,
      scenarioParams.rescueSafetyInspected
    );
    return { optimiserOut: opt, negotiation: neg };
  }, [
    snapshot,
    scenarios,
    weights,
    scenarioParams.coldStorageDetourMinutes,
    scenarioParams.rescueSafetyInspected,
  ]);

  const topItem = optimiserOut.ranked[0] ?? null;
  const currentRoundObj =
    negotiation.rounds.find((r) => r.round === activeRound) ??
    negotiation.rounds[0];

  const openApproval = (mode: 'approved' | 'rejected', sc: ScenarioResult) => {
    setSavedBanner(null);
    setDialogState({ open: true, mode, scenario: sc });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-[#1B2326]">
              Decision Centre — {shipment.id}
            </h1>
            <StatusChip level={snapshot.riskLevel} />
            <SourceBadge
              source="ESTIMATED"
              detail="Deterministic rules & weighted multi-objective optimiser (no LLM)"
            />
          </div>
          <p className="tabular-nums mt-1 text-sm text-[#627075]">
            {commodity.name} ({shipment.quantityKg.toLocaleString('en-IN')} kg) •
            Hard safety constraints filter options first; weights re-rank
            feasible actions live.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveScreen('future-engine')}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#DDE4E5] bg-white px-3 text-xs font-medium text-[#1B2326] transition-colors hover:bg-[#F5F7F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66]"
        >
          <Edit3 className="h-3.5 w-3.5 text-[#3E667D]" strokeWidth={1.75} aria-hidden="true" />
          <span>Edit Scenario Parameters</span>
        </button>
      </div>

      {savedBanner && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#B6DFCD] bg-[#E8F5EE] px-4 py-3 text-xs text-[#175B3E]"
        >
          <span className="font-medium">{savedBanner}</span>
          <button
            type="button"
            onClick={() => setActiveScreen('social-impact')}
            className="font-medium underline hover:text-[#0E3F2B]"
          >
            Open Social Impact →
          </button>
        </div>
      )}

      {/* Weight Sliders + Why This Ranked First */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="cg-panel p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Scale className="h-4 w-4 text-[#3E667D]" strokeWidth={1.75} aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#1B2326]">
                Objective Weights (Live)
              </h2>
            </div>
            <button
              type="button"
              onClick={resetWeights}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-[#DDE4E5] bg-white px-2 text-[11px] font-medium text-[#4B585C] transition-colors hover:bg-[#F5F7F7] hover:text-[#1B2326] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66]"
            >
              <RotateCcw className="h-3 w-3" strokeWidth={1.75} />
              <span>Reset</span>
            </button>
          </div>

          <div className="space-y-3 text-xs">
            {(
              [
                ['quality', 'Quality Preservation'],
                ['economic', 'Economic Net Value'],
                ['energy', 'Energy Efficiency'],
                ['social', 'Social / Food Rescue'],
              ] as const
            ).map(([key, label]) => (
              <div key={key}>
                <div className="mb-1 flex justify-between">
                  <label htmlFor={`w-${key}`} className="font-medium text-[#4B585C]">
                    {label}
                  </label>
                  <span className="tabular-nums font-mono font-semibold text-[#1B2326]">
                    {(optimiserOut.normalizedWeights[key] * 100).toFixed(0)}%
                    <span className="ml-1 text-[10px] font-normal text-[#627075]">
                      (raw {weights[key].toFixed(2)})
                    </span>
                  </span>
                </div>
                <input
                  id={`w-${key}`}
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={weights[key]}
                  onChange={(e) =>
                    setWeights({ [key]: Number(e.target.value) })
                  }
                  className="w-full accent-[#1F5C66]"
                />
              </div>
            ))}
          </div>

          <label className="mt-3.5 flex cursor-pointer items-center gap-2 border-t border-[#DDE4E5] pt-3 text-xs text-[#1B2326]">
            <input
              type="checkbox"
              checked={scenarioParams.rescueSafetyInspected}
              onChange={(e) =>
                setScenarioParams({ rescueSafetyInspected: e.target.checked })
              }
              className="h-3.5 w-3.5 accent-[#1F5C66]"
            />
            <span>Safety inspection cleared (unlock Food Rescue E)</span>
          </label>
        </div>

        {/* Why Ranked First + Primary Approval Actions */}
        <div className="cg-panel flex flex-col justify-between p-5 xl:col-span-2">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-[#1F5C66]" strokeWidth={1.75} aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[#1B2326]">
                  Why This Ranked First
                </h2>
              </div>
              {topItem && (
                <span className="tabular-nums rounded-full border border-[#BBD3D7] bg-[#EDF5F6] px-3 py-0.5 font-mono text-xs font-semibold text-[#153F46]">
                  Score {topItem.totalScore} / 100
                </span>
              )}
            </div>

            <p className="mt-3 text-sm leading-relaxed text-[#1B2326]">
              {optimiserOut.whyFirst}
            </p>

            {topItem?.scenario.humanReviewRequired && (
              <div className="mt-3 rounded-md border border-[#E6D4A6] bg-[#FBF5E4] px-3 py-2 text-xs font-medium text-[#855800]">
                Human review required: telemetry reliability is below 60% or has
                a &gt;3h gap.
              </div>
            )}
          </div>

          {topItem && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#DDE4E5] pt-4">
              <div className="text-xs text-[#627075]">
                Recommended action:{' '}
                <strong className="text-[#1B2326]">
                  {topItem.scenario.id}: {topItem.scenario.name}
                </strong>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => openApproval('approved', topItem.scenario)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#1F5C66] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#153F46] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Approve #1</span>
                </button>
                <button
                  type="button"
                  onClick={() => openApproval('rejected', topItem.scenario)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#E8BDC5] bg-[#FBECEF] px-3 text-xs font-medium text-[#9F1D35] transition-colors hover:bg-[#F6DFE4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66]"
                >
                  <XCircle className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Reject</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveScreen('future-engine')}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#DDE4E5] bg-white px-3 text-xs font-medium text-[#1B2326] transition-colors hover:bg-[#F5F7F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66]"
                >
                  <Edit3 className="h-3.5 w-3.5 text-[#3E667D]" strokeWidth={1.75} aria-hidden="true" />
                  <span>Edit Parameters</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Ranked Feasible Actions + Blocked Actions */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="cg-panel overflow-hidden xl:col-span-2">
          <div className="flex items-center justify-between border-b border-[#DDE4E5] bg-[#F5F7F7]/70 px-4 py-3">
            <h2 className="text-sm font-semibold text-[#1B2326]">
              Ranked Feasible Actions ({optimiserOut.ranked.length})
            </h2>
            <SourceBadge source="ESTIMATED" />
          </div>

          <div className="divide-y divide-[#DDE4E5]">
            {optimiserOut.ranked.length === 0 ? (
              <div className="p-6 text-xs text-[#627075]">
                No scenarios currently pass all hard safety and capacity
                constraints. Adjust parameters in Future Engine or escalate to
                operator review.
              </div>
            ) : (
              optimiserOut.ranked.map((item) => {
                const sc = item.scenario;
                return (
                  <div key={sc.id} className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="tabular-nums rounded border border-[#BBD3D7] bg-[#EDF5F6] px-2 py-0.5 font-mono text-xs font-semibold text-[#153F46]">
                            #{item.rank}
                          </span>
                          <span className="text-sm font-semibold text-[#1B2326]">
                            Scenario {sc.id}: {sc.name}
                          </span>
                          <StatusChip
                            level={classifyRiskBand(sc.arrivalQualityIndex.p50)}
                          />
                          {sc.humanReviewRequired && (
                            <span className="rounded border border-[#E6D4A6] bg-[#FBF5E4] px-1.5 py-0.5 text-[10px] font-semibold text-[#9A6700]">
                              Human Review Required
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-[#627075]">
                          {sc.description}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="tabular-nums font-mono text-sm font-semibold text-[#1B2326]">
                          {item.totalScore} pts
                        </span>
                        <button
                          type="button"
                          onClick={() => openApproval('approved', sc)}
                          className="inline-flex h-8 items-center rounded-md border border-[#BBD3D7] bg-[#EDF5F6] px-2.5 text-xs font-medium text-[#153F46] transition-colors hover:bg-[#DCECEF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66]"
                        >
                          Approve
                        </button>
                      </div>
                    </div>

                    <div className="tabular-nums mt-3 grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
                      <div className="rounded border border-[#DDE4E5] bg-[#F5F7F7] px-2.5 py-1.5">
                        <span className="text-[#627075]">Net: </span>
                        <span className="font-mono font-semibold text-[#1B2326]">
                          ₹{sc.netValueInr.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="rounded border border-[#DDE4E5] bg-[#F5F7F7] px-2.5 py-1.5">
                        <span className="text-[#627075]">QI P50: </span>
                        <span className="font-mono font-semibold text-[#1F5C66]">
                          {sc.arrivalQualityIndex.p50.toFixed(1)}
                        </span>
                      </div>
                      <div className="rounded border border-[#DDE4E5] bg-[#F5F7F7] px-2.5 py-1.5">
                        <span className="text-[#627075]">Energy: </span>
                        <span className="font-mono text-[#1B2326]">
                          {sc.energyKwh} kWh
                        </span>
                      </div>
                      <div className="rounded border border-[#DDE4E5] bg-[#F5F7F7] px-2.5 py-1.5">
                        <span className="text-[#627075]">Rescued: </span>
                        <span className="font-mono text-[#1B2326]">
                          {sc.rescuedKg} kg
                        </span>
                      </div>
                    </div>

                    <div className="tabular-nums mt-2 flex flex-wrap gap-3 text-[10px] text-[#627075]">
                      <span>Quality {item.breakdown.qualityScore}</span>
                      <span>Economic {item.breakdown.economicScore}</span>
                      <span>Energy {item.breakdown.energyScore}</span>
                      <span>Social {item.breakdown.socialScore}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Blocked Actions */}
        <div className="cg-panel overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#DDE4E5] bg-[#F5F7F7]/70 px-4 py-3">
            <div className="flex items-center gap-2">
              <Ban className="h-4 w-4 text-[#9F1D35]" strokeWidth={1.75} aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#1B2326]">
                Blocked Actions ({optimiserOut.blocked.length})
              </h2>
            </div>
            <span className="text-[11px] text-[#627075]">Never ranked</span>
          </div>

          <div className="space-y-3 p-4">
            {optimiserOut.blocked.length === 0 ? (
              <p className="text-xs text-[#627075]">
                No scenarios are currently blocked by hard constraints.
              </p>
            ) : (
              optimiserOut.blocked.map((b) => (
                <div
                  key={b.id}
                  className="rounded-md border border-[#E8BDC5] bg-[#FDF7F8] p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#1B2326]">
                      Scenario {b.id}: {b.name}
                    </span>
                    <StatusChip level="Blocked" />
                  </div>
                  <ul className="mt-2 space-y-1 text-[11px] text-[#9F1D35]">
                    {b.blockReasons.map((reason) => (
                      <li key={reason}>• {reason}</li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Deterministic Multi-Agent 2-Round Negotiation */}
      <div className="cg-panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Bot className="h-4 w-4 text-[#1F5C66]" strokeWidth={1.75} aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#1B2326]">
                Deterministic Agent Negotiation (2 Rounds, Zero LLM)
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[#627075]">
              {currentRoundObj.title} — disagreements remain visible for the
              operator.
            </p>
          </div>

          <div className="inline-flex rounded-md border border-[#DDE4E5] bg-[#F5F7F7] p-0.5">
            {([1, 2] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setActiveRound(r)}
                className={`rounded px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66] ${
                  activeRound === r
                    ? 'bg-[#1F5C66] text-white'
                    : 'text-[#627075] hover:text-[#1B2326]'
                }`}
              >
                Round {r}
              </button>
            ))}
          </div>
        </div>

        {currentRoundObj.disagreements.length > 0 && (
          <div className="mt-3 rounded-md border border-[#E6D4A6] bg-[#FBF5E4] p-3 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-[#9A6700]">
              <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>Visible Disagreements &amp; Objections</span>
            </div>
            <ul className="mt-1.5 space-y-1 text-[11px] text-[#6E4900]">
              {currentRoundObj.disagreements.map((d) => (
                <li key={d}>• {d}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {currentRoundObj.proposals.map((prop) => (
            <div
              key={prop.proposal_id}
              className="rounded-md border border-[#DDE4E5] bg-[#F5F7F7] p-3.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#1B2326]">
                  {prop.agent_name}
                </span>
                <span
                  className={`rounded border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                    prop.status === 'recommended'
                      ? 'border-[#B6DFCD] bg-[#E8F5EE] text-[#175B3E]'
                      : prop.status === 'blocked'
                        ? 'border-[#E8BDC5] bg-[#FBECEF] text-[#9F1D35]'
                        : prop.status === 'objected'
                          ? 'border-[#E6D4A6] bg-[#FBF5E4] text-[#9A6700]'
                          : prop.status === 'revised'
                            ? 'border-[#C2D1DB] bg-[#EDF2F6] text-[#2F5266]'
                            : 'border-[#DDE4E5] bg-white text-[#4B585C]'
                  }`}
                >
                  {prop.status}
                </span>
              </div>

              <div className="mt-1.5 font-medium text-[#153F46]">
                Proposes {prop.proposed_action}: {prop.proposed_label}
              </div>

              <ul className="mt-2 space-y-1 text-[11px] text-[#4B585C]">
                {prop.supporting_evidence.map((ev) => (
                  <li key={ev}>• {ev}</li>
                ))}
              </ul>

              {prop.notes && (
                <p className="mt-2 rounded border border-[#E6D4A6] bg-[#FBF5E4] p-2 text-[11px] text-[#855800]">
                  {prop.notes}
                </p>
              )}

              <div className="mt-2 border-t border-[#DDE4E5] pt-2 text-[10px] text-[#627075]">
                Uncertainty: {prop.uncertainty}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Audit Log Preview */}
      <div className="cg-panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDE4E5] bg-[#F5F7F7]/70 px-4 py-3">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-[#1F5C66]" strokeWidth={1.75} />
            <h2 className="text-sm font-semibold text-[#1B2326]">
              Decision Audit Log ({auditLog.length})
            </h2>
          </div>
          <span className="text-xs text-[#627075]">
            Persisted locally with snapshot ID, model version &amp; source mix
          </span>
        </div>

        {auditLog.length === 0 ? (
          <div className="p-5 text-xs text-[#627075]">
            No decisions logged yet. Click <strong className="text-[#1B2326]">Approve</strong> or{' '}
            <strong className="text-[#1B2326]">Reject</strong> on a ranked scenario above to record an audit
            entry.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DDE4E5] bg-[#F5F7F7] text-[10px] font-semibold uppercase tracking-wider text-[#627075]">
                <tr>
                  <th className="px-4 py-2.5">Time (IST)</th>
                  <th className="px-4 py-2.5">Actor</th>
                  <th className="px-4 py-2.5">Shipment</th>
                  <th className="px-4 py-2.5">Action</th>
                  <th className="px-4 py-2.5">Decision</th>
                  <th className="px-4 py-2.5">Snapshot &amp; Model</th>
                  <th className="px-4 py-2.5">Notes</th>
                </tr>
              </thead>
              <tbody className="tabular-nums divide-y divide-[#DDE4E5]">
                {auditLog.map((rec) => (
                  <tr key={rec.id} className="hover:bg-[#F5F7F7]">
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[#1B2326]">
                      {formatISTClock(rec.timestamp)}
                    </td>
                    <td className="px-4 py-2.5 text-[#1B2326]">{rec.operator}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[#1B2326]">
                      {rec.shipmentId}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-[#153F46]">
                      {rec.chosenScenarioId}: {rec.chosenActionName}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`rounded border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          rec.decisionStatus === 'approved'
                            ? 'border-[#B6DFCD] bg-[#E8F5EE] text-[#175B3E]'
                            : 'border-[#E8BDC5] bg-[#FBECEF] text-[#9F1D35]'
                        }`}
                      >
                        {rec.decisionStatus}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-[#627075]">
                      {rec.snapshotId} ({rec.modelVersion})
                    </td>
                    <td className="px-4 py-2.5 text-[#4B585C]">{rec.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ApprovalDialog
        open={dialogState.open}
        mode={dialogState.mode}
        scenario={dialogState.scenario}
        snapshot={snapshot}
        requiredChecks={
          dialogState.scenario
            ? standardHumanChecks(dialogState.scenario, snapshot)
            : []
        }
        normalizedWeights={optimiserOut.normalizedWeights}
        onClose={() =>
          setDialogState((prev) => ({ ...prev, open: false }))
        }
        onSaved={() =>
          setSavedBanner(
            `Audit entry recorded by Operator for ${shipment.id} (${dialogState.mode}).`
          )
        }
      />
    </div>
  );
}
