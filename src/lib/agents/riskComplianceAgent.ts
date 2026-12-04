import { AgentContext, buildBaseConstraints, standardHumanChecks } from '@/lib/agents/shared';
import { AgentProposal } from '@/lib/types';

export function runRiskComplianceAgent(
  ctx: AgentContext,
  round: 1 | 2
): {
  proposal: AgentProposal;
  blockedSummary: string[];
} {
  const blocked = ctx.scenarios.filter((s) => !s.feasible);
  const feasible = ctx.scenarios.filter((s) => s.feasible);

  const safest =
    [...(feasible.length > 0 ? feasible : ctx.scenarios)].sort(
      (a, b) =>
        a.lossProbability - b.lossProbability ||
        b.arrivalQualityIndex.p50 - a.arrivalQualityIndex.p50
    )[0] ?? ctx.scenarios[0];

  const blockedSummary = blocked.map(
    (b) => `Scenario ${b.id} (${b.name}) BLOCKED: ${b.blockReasons.join('; ')}`
  );

  const hasObjections = blocked.length > 0 || ctx.snapshot.insufficientData;

  return {
    blockedSummary,
    proposal: {
      proposal_id: `prop-risk-r${round}-${ctx.snapshot.snapshotId}`,
      agent_name: 'Risk & Compliance Agent',
      input_snapshot_id: ctx.snapshot.snapshotId,
      proposed_action: safest.id,
      proposed_label: safest.name,
      supporting_evidence: [
        `${feasible.length} of ${ctx.scenarios.length} scenarios pass all hard safety & capacity constraints.`,
        ...blockedSummary,
      ],
      estimated_outcomes: {
        netValueInr: safest.netValueInr,
        lossProbability: safest.lossProbability,
        rescuedKg: safest.rescuedKg,
        energyKwh: safest.energyKwh,
      },
      constraints_checked: buildBaseConstraints(safest, ctx.snapshot),
      uncertainty: ctx.snapshot.insufficientData
        ? 'Insufficient data (<60% completeness or >3h gap) — human review required.'
        : 'Quality estimate is NOT a food-safety certification; physical inspection required.',
      required_human_checks: standardHumanChecks(safest, ctx.snapshot),
      status: hasObjections ? 'objected' : 'proposed',
      notes:
        blocked.length > 0
          ? `Hard-constraint blocks enforced on ${blocked.map((b) => b.id).join(', ')}.`
          : 'All hard safety rules cleared for ranked options.',
    },
  };
}
