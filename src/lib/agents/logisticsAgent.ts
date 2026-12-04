import { AgentContext, buildBaseConstraints, standardHumanChecks } from '@/lib/agents/shared';
import { AgentProposal } from '@/lib/types';

export function runLogisticsAgent(
  ctx: AgentContext,
  round: 1 | 2,
  energyObjectedToC: boolean
): AgentProposal {
  const feasible = ctx.scenarios.filter((s) => s.feasible);
  const pool = feasible.length > 0 ? feasible : ctx.scenarios;

  // Round 1 picks earliest feasible arrival; Round 2 adapts if Energy objected to Cold Storage detour
  const sortedByArrival = [...pool].sort(
    (a, b) =>
      new Date(a.arrivalTime).getTime() - new Date(b.arrivalTime).getTime()
  );

  let chosen = sortedByArrival[0];
  let note: string | undefined;

  if (round === 2 && energyObjectedToC) {
    // Prefer faster low-detour diversion (B or D) over long cold-storage hold when feasible
    const fastLowDetour = sortedByArrival.find((s) => s.id === 'B' || s.id === 'D');
    if (fastLowDetour) {
      chosen = fastLowDetour;
      note = `Revised in Round 2: shifted from long detour (${ctx.coldStorageDetourMinutes}m) to faster diversion ${chosen.id} to reduce transit exposure and energy draw.`;
    }
  }

  return {
    proposal_id: `prop-logistics-r${round}-${ctx.snapshot.snapshotId}`,
    agent_name: 'Logistics Agent',
    input_snapshot_id: ctx.snapshot.snapshotId,
    proposed_action: chosen.id,
    proposed_label: chosen.name,
    supporting_evidence: [
      `Distance remaining on primary corridor: ${ctx.snapshot.position.distanceRemainingKm} km at ${ctx.snapshot.speedKmh} km/h.`,
      `Scenario ${chosen.id} reaches market earliest among feasible options with ₹${chosen.logisticsCostInr.toLocaleString('en-IN')} transport cost.`,
    ],
    estimated_outcomes: {
      netValueInr: chosen.netValueInr,
      lossProbability: chosen.lossProbability,
      rescuedKg: chosen.rescuedKg,
      energyKwh: chosen.energyKwh,
    },
    constraints_checked: buildBaseConstraints(chosen, ctx.snapshot),
    uncertainty: 'Travel time perturbed by lognormal(0, 0.15) across 200 simulated runs.',
    required_human_checks: standardHumanChecks(chosen, ctx.snapshot),
    status: round === 2 && note ? 'revised' : chosen.feasible ? 'proposed' : 'blocked',
    notes: note,
  };
}
