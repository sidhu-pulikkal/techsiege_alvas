import { runEnergyAgent } from '@/lib/agents/energyAgent';
import { runLogisticsAgent } from '@/lib/agents/logisticsAgent';
import { runMarketAgent } from '@/lib/agents/marketAgent';
import { runQualityAgent } from '@/lib/agents/qualityAgent';
import { runRescueAgent } from '@/lib/agents/rescueAgent';
import { runRiskComplianceAgent } from '@/lib/agents/riskComplianceAgent';
import { AgentContext, buildBaseConstraints, standardHumanChecks } from '@/lib/agents/shared';
import { rankScenarios } from '@/lib/optimiser';
import {
  AgentProposal,
  NegotiationRound,
  OptimiserWeights,
  ScenarioResult,
  TwinSnapshot,
} from '@/lib/types';

export interface CoordinationOutput {
  rounds: NegotiationRound[];
  topRankedScenario: ScenarioResult | null;
}

/**
 * Deterministic 2-round negotiation coordinator (zero LLM APIs).
 * Keeps agent disagreements and constraint blocks explicitly visible.
 */
export function runAgentNegotiation(
  snapshot: TwinSnapshot,
  scenarios: ScenarioResult[],
  weights: OptimiserWeights,
  coldStorageDetourMinutes: number,
  rescueSafetyInspected: boolean
): CoordinationOutput {
  const ctx: AgentContext = {
    snapshot,
    scenarios,
    coldStorageDetourMinutes,
    rescueSafetyInspected,
  };

  // Round 1: Initial proposals + Risk/Energy objections
  const r1Quality = runQualityAgent(ctx);
  const r1Logistics = runLogisticsAgent(ctx, 1, false);
  const r1Market = runMarketAgent(ctx);
  const r1Energy = runEnergyAgent(ctx, 1);
  const r1Rescue = runRescueAgent(ctx, 1);
  const r1Risk = runRiskComplianceAgent(ctx, 1);

  const r1Disagreements: string[] = [];
  if (r1Quality.proposed_action !== r1Market.proposed_action) {
    r1Disagreements.push(
      `Quality Agent favors Scenario ${r1Quality.proposed_action} (QI ${scenarios.find((s) => s.id === r1Quality.proposed_action)?.arrivalQualityIndex.p50.toFixed(1)}), while Market Agent favors Scenario ${r1Market.proposed_action} (Net ₹${r1Market.estimated_outcomes.netValueInr.toLocaleString('en-IN')}).`
    );
  }
  if (r1Energy.objectedToColdStorage) {
    r1Disagreements.push(r1Energy.proposal.notes!);
  }
  for (const b of r1Risk.blockedSummary) {
    r1Disagreements.push(b);
  }

  // Round 2: Revised proposals + Coordinator synthesis
  const r2Logistics = runLogisticsAgent(ctx, 2, r1Energy.objectedToColdStorage);
  const r2Energy = runEnergyAgent(ctx, 2);
  const r2Rescue = runRescueAgent(ctx, 2);
  const r2Risk = runRiskComplianceAgent(ctx, 2);

  const optimiserOut = rankScenarios(scenarios, weights);
  const top = optimiserOut.ranked[0]?.scenario ?? null;

  const coordinatorProposal: AgentProposal = top
    ? {
        proposal_id: `prop-coord-${snapshot.snapshotId}`,
        agent_name: 'Decision Coordinator',
        input_snapshot_id: snapshot.snapshotId,
        proposed_action: top.id,
        proposed_label: top.name,
        supporting_evidence: [
          optimiserOut.whyFirst,
          `${optimiserOut.ranked.length} feasible option(s) ranked; ${optimiserOut.blocked.length} option(s) hard-blocked.`,
        ],
        estimated_outcomes: {
          netValueInr: top.netValueInr,
          lossProbability: top.lossProbability,
          rescuedKg: top.rescuedKg,
          energyKwh: top.energyKwh,
        },
        constraints_checked: buildBaseConstraints(top, snapshot),
        uncertainty: `Model estimate across 200 Monte Carlo futures; human approval mandatory.`,
        required_human_checks: standardHumanChecks(top, snapshot),
        status: 'recommended',
        notes:
          r1Disagreements.length > 0
            ? 'All Round 1 objections & trade-offs remain visible below for operator sign-off.'
            : 'Consensus across domain agents.',
      }
    : {
        proposal_id: `prop-coord-none-${snapshot.snapshotId}`,
        agent_name: 'Decision Coordinator',
        input_snapshot_id: snapshot.snapshotId,
        proposed_action: 'A',
        proposed_label: 'All Actions Blocked — Escalate to Human Operator',
        supporting_evidence: r1Risk.blockedSummary,
        estimated_outcomes: {
          netValueInr: scenarios[0]?.netValueInr ?? 0,
          lossProbability: scenarios[0]?.lossProbability ?? 1,
          rescuedKg: 0,
          energyKwh: scenarios[0]?.energyKwh ?? 0,
        },
        constraints_checked: buildBaseConstraints(scenarios[0], snapshot),
        uncertainty: 'No automated scenario satisfies all safety constraints.',
        required_human_checks: [
          'Immediate manual food-safety inspection and disposal/salvage decision required.',
        ],
        status: 'blocked',
      };

  const r2Disagreements = [...r1Disagreements];
  if (r2Logistics.notes) {
    r2Disagreements.push(r2Logistics.notes);
  }

  return {
    topRankedScenario: top,
    rounds: [
      {
        round: 1,
        title: 'Round 1 — Domain Proposals & Hard-Constraint Objections',
        proposals: [
          r1Quality,
          r1Logistics,
          r1Market,
          r1Energy.proposal,
          r1Rescue,
          r1Risk.proposal,
        ],
        disagreements: r1Disagreements,
      },
      {
        round: 2,
        title: 'Round 2 — Revised Proposals & Coordinator Recommendation',
        proposals: [
          r1Quality,
          r2Logistics,
          r1Market,
          r2Energy.proposal,
          r2Rescue,
          r2Risk.proposal,
          coordinatorProposal,
        ],
        disagreements: r2Disagreements,
      },
    ],
  };
}
