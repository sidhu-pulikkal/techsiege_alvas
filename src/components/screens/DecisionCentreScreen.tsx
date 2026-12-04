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
import { formatISTClock } from '@/lib/time';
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
  const marketSummary = resolveShipmentMarkets(
    shipment,
    pricesByShipment[shipment.id]
  );

  const { snapshot, optimiserOut, negotiation } = useMemo(() => {
    const tl = simulate(shipment, shipment.seed, shipment.events, simTime, {
      faultLevel,
      weatherData,
    });
    const snap = buildTwinSnapshot(shipment, tl, weatherData);
    const scenarios = evaluateScenarios({
      shipment,
      timeline: tl,
      snapshot: snap,
      primaryMarket: marketSummary.primaryMarket,
      alternativeMarkets: marketSummary.alternativeMarkets,
      params: scenarioParams,
      weatherData,
    });
    const opt = rankScenarios(scenarios, weights);
    const neg = runAgentNegotiation(
      snap,
      scenarios,
      weights,
      scenarioParams.coldStorageDetourMinutes,
      scenarioParams.rescueSafetyInspected
    );
    return {
      snapshot: snap,
      optimiserOut: opt,
      negotiation: neg,
    };
  }, [
    shipment,
    simTime,
    faultLevel,
    weatherData,
    marketSummary,
    scenarioParams,
    weights,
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
            <h1 className="text-xl font-semibold tracking-tight text-[#E6EEF8]">
              Decision Centre — {shipment.id}
            </h1>
            <StatusChip level={snapshot.riskLevel} />
            <SourceBadge
              source="ESTIMATED"
              detail="Deterministic rules & weighted multi-objective optimiser (no LLM)"
            />
          </div>
          <p className="mt-1 text-sm text-[#8FA3BF]">
            {commodity.name} ({shipment.quantityKg.toLocaleString('en-IN')} kg) •
            Hard safety constraints filter options first; weights re-rank
            feasible actions live.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveScreen('future-engine')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#111C30] px-3 py-2 text-xs font-medium text-[#E6EEF8] hover:border-[#4D9CFF]/40"
        >
          <Edit3 className="h-3.5 w-3.5 text-[#4D9CFF]" aria-hidden="true" />
          <span>Edit Scenario Parameters</span>
        </button>
      </div>

      {savedBanner && (
        <div
          role="status"
          className="flex items-center justify-between rounded-xl border border-[#28D7C0]/40 bg-[#28D7C0]/12 px-4 py-3 text-xs text-[#28D7C0]"
        >
          <span className="font-medium">{savedBanner}</span>
          <button
            type="button"
            onClick={() => setActiveScreen('social-impact')}
            className="underline hover:text-[#E6EEF8]"
          >
            Open Social Impact →
          </button>
        </div>
      )}

      {/* Weight Sliders + Why This Ranked First */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="cg-card p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Scale className="h-4 w-4 text-[#4D9CFF]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#E6EEF8]">
                Objective Weights (Live)
              </h2>
            </div>
            <button
              type="button"
              onClick={resetWeights}
              className="inline-flex items-center gap-1 rounded border border-white/10 px-2 py-1 text-[11px] text-[#8FA3BF] hover:text-[#E6EEF8]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset</span>
            </button>
          </div>

          <div className="space-y-3 text-xs">
            {(
              [
                ['quality', 'Quality Preservation', '#28D7C0'],
                ['economic', 'Economic Net Value', '#4D9CFF'],
                ['energy', 'Energy Efficiency', '#F5B942'],
                ['social', 'Social / Food Rescue', '#FF8A4C'],
              ] as const
            ).map(([key, label, color]) => (
              <div key={key}>
                <div className="mb-1 flex justify-between">
                  <label htmlFor={`w-${key}`} className="text-[#8FA3BF]">
                    {label}
                  </label>
                  <span className="font-mono font-semibold text-[#E6EEF8]">
                    {(optimiserOut.normalizedWeights[key] * 100).toFixed(0)}%
                    <span className="ml-1 text-[10px] text-[#8FA3BF]">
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
                  style={{ accentColor: color }}
                  className="w-full"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Why Ranked First + Primary Approval Actions */}
        <div className="cg-card flex flex-col justify-between p-5 xl:col-span-2">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-[#28D7C0]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[#E6EEF8]">
                  Why This Ranked First
                </h2>
              </div>
              {topItem && (
                <span className="rounded-full border border-[#28D7C0]/35 bg-[#28D7C0]/15 px-3 py-0.5 font-mono text-xs font-bold text-[#28D7C0]">
                  Score {topItem.totalScore} / 100
                </span>
              )}
            </div>

            <p className="mt-3 text-sm leading-relaxed text-[#E6EEF8]">
              {optimiserOut.whyFirst}
            </p>

            {topItem?.scenario.humanReviewRequired && (
              <div className="mt-3 rounded-lg border border-[#F5B942]/40 bg-[#F5B942]/12 px-3 py-2 text-xs font-medium text-[#F5B942]">
                Human review required: telemetry reliability is below 60% or has
                a &gt;3h gap.
              </div>
            )}
          </div>

          {topItem && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
              <div className="text-xs text-[#8FA3BF]">
                Recommended action:{' '}
                <strong className="text-[#E6EEF8]">
                  {topItem.scenario.id}: {topItem.scenario.name}
                </strong>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => openApproval('approved', topItem.scenario)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#28D7C0] px-3.5 py-2 text-xs font-semibold text-[#080D18] transition hover:bg-[#28D7C0]/90"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Approve #1</span>
                </button>
                <button
                  type="button"
                  onClick={() => openApproval('rejected', topItem.scenario)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#FF5470]/40 bg-[#FF5470]/15 px-3 py-2 text-xs font-semibold text-[#FF5470] transition hover:bg-[#FF5470]/25"
                >
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reject</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveScreen('future-engine')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-xs font-medium text-[#E6EEF8] hover:border-white/25"
                >
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Edit Parameters</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Ranked Feasible Actions + Blocked Actions */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="cg-card overflow-hidden xl:col-span-2">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
            <h2 className="text-sm font-semibold text-[#E6EEF8]">
              Ranked Feasible Actions ({optimiserOut.ranked.length})
            </h2>
            <SourceBadge source="ESTIMATED" />
          </div>

          <div className="divide-y divide-white/[0.06]">
            {optimiserOut.ranked.length === 0 ? (
              <div className="p-6 text-xs text-[#8FA3BF]">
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
                          <span className="rounded bg-[#28D7C0]/15 px-2 py-0.5 font-mono text-xs font-bold text-[#28D7C0]">
                            #{item.rank}
                          </span>
                          <span className="text-sm font-semibold text-[#E6EEF8]">
                            Scenario {sc.id}: {sc.name}
                          </span>
                          <StatusChip
                            level={classifyRiskBand(sc.arrivalQualityIndex.p50)}
                          />
                          {sc.humanReviewRequired && (
                            <span className="rounded border border-[#F5B942]/40 bg-[#F5B942]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#F5B942]">
                              Human Review Required
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-[#8FA3BF]">
                          {sc.description}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-[#E6EEF8]">
                          {item.totalScore} pts
                        </span>
                        <button
                          type="button"
                          onClick={() => openApproval('approved', sc)}
                          className="rounded-lg border border-[#28D7C0]/40 bg-[#28D7C0]/12 px-2.5 py-1 text-xs font-semibold text-[#28D7C0] hover:bg-[#28D7C0]/25"
                        >
                          Approve
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
                      <div className="rounded bg-[#0C1729] px-2.5 py-1.5">
                        <span className="text-[#8FA3BF]">Net: </span>
                        <span className="font-mono font-semibold text-[#E6EEF8]">
                          ₹{sc.netValueInr.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="rounded bg-[#0C1729] px-2.5 py-1.5">
                        <span className="text-[#8FA3BF]">QI P50: </span>
                        <span className="font-mono font-semibold text-[#28D7C0]">
                          {sc.arrivalQualityIndex.p50.toFixed(1)}
                        </span>
                      </div>
                      <div className="rounded bg-[#0C1729] px-2.5 py-1.5">
                        <span className="text-[#8FA3BF]">Energy: </span>
                        <span className="font-mono text-[#E6EEF8]">
                          {sc.energyKwh} kWh
                        </span>
                      </div>
                      <div className="rounded bg-[#0C1729] px-2.5 py-1.5">
                        <span className="text-[#8FA3BF]">Rescued: </span>
                        <span className="font-mono text-[#E6EEF8]">
                          {sc.rescuedKg} kg
                        </span>
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-3 text-[10px] text-[#8FA3BF]">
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
        <div className="cg-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
            <div className="flex items-center gap-2">
              <Ban className="h-4 w-4 text-[#FF5470]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#E6EEF8]">
                Blocked Actions ({optimiserOut.blocked.length})
              </h2>
            </div>
            <span className="text-[11px] text-[#8FA3BF]">Never ranked</span>
          </div>

          <div className="space-y-3 p-4">
            {optimiserOut.blocked.length === 0 ? (
              <p className="text-xs text-[#8FA3BF]">
                No scenarios are currently blocked by hard constraints.
              </p>
            ) : (
              optimiserOut.blocked.map((b) => (
                <div
                  key={b.id}
                  className="rounded-xl border border-[#FF5470]/35 bg-[#FF5470]/10 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#E6EEF8]">
                      Scenario {b.id}: {b.name}
                    </span>
                    <StatusChip level="Blocked" />
                  </div>
                  <ul className="mt-2 space-y-1 text-[11px] text-[#FF5470]">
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
      <div className="cg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Bot className="h-4 w-4 text-[#28D7C0]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#E6EEF8]">
                Deterministic Agent Negotiation (2 Rounds, Zero LLM)
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[#8FA3BF]">
              {currentRoundObj.title} — disagreements remain visible for the
              operator.
            </p>
          </div>

          <div className="inline-flex rounded-lg border border-white/[0.08] bg-[#080D18] p-0.5">
            {([1, 2] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setActiveRound(r)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  activeRound === r
                    ? 'bg-[#4D9CFF] text-[#080D18] font-semibold'
                    : 'text-[#8FA3BF] hover:text-[#E6EEF8]'
                }`}
              >
                Round {r}
              </button>
            ))}
          </div>
        </div>

        {currentRoundObj.disagreements.length > 0 && (
          <div className="mt-3 rounded-xl border border-[#F5B942]/35 bg-[#F5B942]/10 p-3 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-[#F5B942]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Visible Disagreements &amp; Objections</span>
            </div>
            <ul className="mt-1.5 space-y-1 text-[11px] text-[#E6EEF8]/90">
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
              className="rounded-xl border border-white/[0.06] bg-[#0C1729] p-3.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#E6EEF8]">
                  {prop.agent_name}
                </span>
                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                    prop.status === 'recommended'
                      ? 'bg-[#28D7C0]/20 text-[#28D7C0]'
                      : prop.status === 'blocked'
                        ? 'bg-[#FF5470]/20 text-[#FF5470]'
                        : prop.status === 'objected'
                          ? 'bg-[#F5B942]/20 text-[#F5B942]'
                          : prop.status === 'revised'
                            ? 'bg-[#4D9CFF]/20 text-[#4D9CFF]'
                            : 'bg-white/10 text-[#E6EEF8]'
                  }`}
                >
                  {prop.status}
                </span>
              </div>

              <div className="mt-1.5 font-medium text-[#28D7C0]">
                Proposes {prop.proposed_action}: {prop.proposed_label}
              </div>

              <ul className="mt-2 space-y-1 text-[11px] text-[#8FA3BF]">
                {prop.supporting_evidence.map((ev) => (
                  <li key={ev}>• {ev}</li>
                ))}
              </ul>

              {prop.notes && (
                <p className="mt-2 rounded bg-white/[0.04] p-2 text-[11px] text-[#F5B942]">
                  {prop.notes}
                </p>
              )}

              <div className="mt-2 border-t border-white/[0.06] pt-2 text-[10px] text-[#8FA3BF]">
                Uncertainty: {prop.uncertainty}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Audit Log Preview */}
      <div className="cg-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-[#28D7C0]" />
            <h2 className="text-sm font-semibold text-[#E6EEF8]">
              Decision Audit Log ({auditLog.length})
            </h2>
          </div>
          <span className="text-xs text-[#8FA3BF]">
            Persisted locally with snapshot ID, model version &amp; source mix
          </span>
        </div>

        {auditLog.length === 0 ? (
          <div className="p-5 text-xs text-[#8FA3BF]">
            No decisions logged yet. Click <strong>Approve</strong> or{' '}
            <strong>Reject</strong> on a ranked scenario above to record an audit
            entry.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/[0.06] bg-[#0C1729] text-[10px] uppercase tracking-wider text-[#8FA3BF]">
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
              <tbody className="divide-y divide-white/[0.05]">
                {auditLog.map((rec) => (
                  <tr key={rec.id}>
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[#E6EEF8]">
                      {formatISTClock(rec.timestamp)}
                    </td>
                    <td className="px-4 py-2.5 text-[#E6EEF8]">{rec.operator}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[#E6EEF8]">
                      {rec.shipmentId}
                    </td>
                    <td className="px-4 py-2.5 text-[#28D7C0]">
                      {rec.chosenScenarioId}: {rec.chosenActionName}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          rec.decisionStatus === 'approved'
                            ? 'bg-[#28D7C0]/20 text-[#28D7C0]'
                            : 'bg-[#FF5470]/20 text-[#FF5470]'
                        }`}
                      >
                        {rec.decisionStatus}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-[#8FA3BF]">
                      {rec.snapshotId} ({rec.modelVersion})
                    </td>
                    <td className="px-4 py-2.5 text-[#8FA3BF]">{rec.notes}</td>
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
