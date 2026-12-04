import { AgentContext, buildBaseConstraints, standardHumanChecks } from '@/lib/agents/shared';
import { AgentProposal } from '@/lib/types';

export function runEnergyAgent(ctx: AgentContext, round: 1 | 2): {
  proposal: AgentProposal;
  objectedToColdStorage: boolean;
} {
  const feasible = ctx.scenarios.filter((s) => s.feasible);
  const pool = feasible.length > 0 ? feasible : ctx.scenarios;
  const lowestEnergy = [...pool].sort((a, b) => a.energyKwh - b.energyKwh)[0];
  const coldStorage = ctx.scenarios.find((s) => s.id === 'C');

  const objectedToColdStorage =
    Boolean(coldStorage) &&
    coldStorage!.energyKwh > lowestEnergy.energyKwh * 2;

  const note = objectedToColdStorage
    ? `Energy objection: Scenario C draws ${coldStorage!.energyKwh} kWh (${coldStorage!.emissionsProxyKgCo2e} kg CO2e proxy) vs ${lowestEnergy.energyKwh} kWh for Scenario ${lowestEnergy.id}.`
    : undefined;

  return {
    objectedToColdStorage,
    proposal: {
      proposal_id: `prop-energy-r${round}-${ctx.snapshot.snapshotId}`,
      agent_name: 'Energy Agent',
      input_snapshot_id: ctx.snapshot.snapshotId,
      proposed_action: lowestEnergy.id,
      proposed_label: lowestEnergy.name,
      supporting_evidence: [
        `Scenario ${lowestEnergy.id} uses lowest energy at ${lowestEnergy.energyKwh} kWh (₹${lowestEnergy.energyCostInr}, ${lowestEnergy.emissionsProxyKgCo2e} kg CO2e emissions proxy).`,
      ],
      estimated_outcomes: {
        netValueInr: lowestEnergy.netValueInr,
        lossProbability: lowestEnergy.lossProbability,
        rescuedKg: lowestEnergy.rescuedKg,
        energyKwh: lowestEnergy.energyKwh,
      },
      constraints_checked: buildBaseConstraints(lowestEnergy, ctx.snapshot),
      uncertainty: 'Grid factor 0.7 kg CO2e/kWh is an ASSUMED emissions proxy only.',
      required_human_checks: standardHumanChecks(lowestEnergy, ctx.snapshot),
      status:
        round === 1 && objectedToColdStorage
          ? 'objected'
          : lowestEnergy.feasible
            ? 'proposed'
            : 'blocked',
      notes: note,
    },
  };
}
