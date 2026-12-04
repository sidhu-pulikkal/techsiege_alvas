import { AgentContext, buildBaseConstraints, standardHumanChecks } from '@/lib/agents/shared';
import { AgentProposal } from '@/lib/types';

export function runMarketAgent(ctx: AgentContext): AgentProposal {
  const feasible = ctx.scenarios.filter((s) => s.feasible);
  const pool = feasible.length > 0 ? feasible : ctx.scenarios;
  const best = [...pool].sort((a, b) => b.netValueInr - a.netValueInr)[0];
  const baseline = ctx.scenarios[0];
  const deltaInr = best.netValueInr - baseline.netValueInr;

  return {
    proposal_id: `prop-market-${ctx.snapshot.snapshotId}`,
    agent_name: 'Market Agent',
    input_snapshot_id: ctx.snapshot.snapshotId,
    proposed_action: best.id,
    proposed_label: best.name,
    supporting_evidence: [
      `Scenario ${best.id} yields ₹${best.netValueInr.toLocaleString('en-IN')} net value (${deltaInr >= 0 ? '+' : ''}₹${deltaInr.toLocaleString('en-IN')} vs baseline A).`,
      `Expected market revenue ₹${best.expectedRevenueInr.toLocaleString('en-IN')} after quality-band pricing.`,
    ],
    estimated_outcomes: {
      netValueInr: best.netValueInr,
      lossProbability: best.lossProbability,
      rescuedKg: best.rescuedKg,
      energyKwh: best.energyKwh,
    },
    constraints_checked: buildBaseConstraints(best, ctx.snapshot),
    uncertainty: `Mandi price realizations depend on arrival quality band and market arrival timing.`,
    required_human_checks: standardHumanChecks(best, ctx.snapshot),
    status: best.feasible ? 'proposed' : 'blocked',
  };
}
