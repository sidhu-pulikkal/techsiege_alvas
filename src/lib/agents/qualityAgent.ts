import { AgentContext, buildBaseConstraints, standardHumanChecks } from '@/lib/agents/shared';
import { AgentProposal } from '@/lib/types';

export function runQualityAgent(ctx: AgentContext): AgentProposal {
  const feasible = ctx.scenarios.filter((s) => s.feasible);
  const pool = feasible.length > 0 ? feasible : ctx.scenarios;
  const best = [...pool].sort(
    (a, b) =>
      b.arrivalQualityIndex.p50 - a.arrivalQualityIndex.p50 ||
      a.lossProbability - b.lossProbability
  )[0];

  const baseline = ctx.scenarios[0];
  const qiGain = Number(
    (best.arrivalQualityIndex.p50 - baseline.arrivalQualityIndex.p50).toFixed(1)
  );

  return {
    proposal_id: `prop-quality-${ctx.snapshot.snapshotId}`,
    agent_name: 'Quality Agent',
    input_snapshot_id: ctx.snapshot.snapshotId,
    proposed_action: best.id,
    proposed_label: best.name,
    supporting_evidence: [
      `Current cargo QI is ${ctx.snapshot.qualityIndex.toFixed(1)} (${ctx.snapshot.riskLevel}).`,
      `Scenario ${best.id} preserves highest arrival QI P50 at ${best.arrivalQualityIndex.p50.toFixed(1)} (${qiGain >= 0 ? '+' : ''}${qiGain} vs baseline A).`,
      `Remaining shelf life P50 is ${ctx.snapshot.remainingShelfLifeHours.p50.toFixed(1)}h (model estimate).`,
    ],
    estimated_outcomes: {
      netValueInr: best.netValueInr,
      lossProbability: best.lossProbability,
      rescuedKg: best.rescuedKg,
      energyKwh: best.energyKwh,
    },
    constraints_checked: buildBaseConstraints(best, ctx.snapshot),
    uncertainty: `Arrival QI range P10 ${best.arrivalQualityIndex.p10.toFixed(1)} – P90 ${best.arrivalQualityIndex.p90.toFixed(1)} (model estimate).`,
    required_human_checks: standardHumanChecks(best, ctx.snapshot),
    status: best.feasible ? 'proposed' : 'blocked',
  };
}
