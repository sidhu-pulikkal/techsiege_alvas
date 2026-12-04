import { AgentContext, buildBaseConstraints, standardHumanChecks } from '@/lib/agents/shared';
import { AgentProposal } from '@/lib/types';

export function runRescueAgent(ctx: AgentContext, round: 1 | 2): AgentProposal {
  const rescue =
    ctx.scenarios.find((s) => s.id === 'E') ?? ctx.scenarios[0];

  const note = !ctx.rescueSafetyInspected
    ? 'Blocked in compliance check: requires authorised person food-safety inspection sign-off before allocating rescued food.'
    : `Safety check enabled: eligible to divert ${rescue.rescuedKg} kg to verified local rescue partners.`;

  return {
    proposal_id: `prop-rescue-r${round}-${ctx.snapshot.snapshotId}`,
    agent_name: 'Rescue Agent',
    input_snapshot_id: ctx.snapshot.snapshotId,
    proposed_action: rescue.id,
    proposed_label: rescue.name,
    supporting_evidence: [
      rescue.feasible
        ? `Redirects ${rescue.rescuedKg} kg for human consumption before market-grade loss.`
        : 'Currently blocked until mandatory safety inspection flag is confirmed.',
      `Remaining cargo still generates ₹${rescue.expectedRevenueInr.toLocaleString('en-IN')} expected revenue.`,
    ],
    estimated_outcomes: {
      netValueInr: rescue.netValueInr,
      lossProbability: rescue.lossProbability,
      rescuedKg: rescue.rescuedKg,
      energyKwh: rescue.energyKwh,
    },
    constraints_checked: buildBaseConstraints(rescue, ctx.snapshot),
    uncertainty: 'Partner capacity and pickup windows use SAMPLE — unverified directory data.',
    required_human_checks: standardHumanChecks(rescue, ctx.snapshot),
    status: rescue.feasible ? 'proposed' : 'blocked',
    notes: note,
  };
}
