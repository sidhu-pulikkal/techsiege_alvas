import { ScenarioResult, TwinSnapshot } from '@/lib/types';

export interface AgentContext {
  snapshot: TwinSnapshot;
  scenarios: ScenarioResult[];
  coldStorageDetourMinutes: number;
  rescueSafetyInspected: boolean;
}

export function buildBaseConstraints(
  scenario: ScenarioResult,
  snapshot: TwinSnapshot
): { name: string; passed: boolean; detail: string }[] {
  return [
    {
      name: 'Fresh-sale loss probability <= 25%',
      passed: scenario.lossProbability <= 0.25,
      detail: `${(scenario.lossProbability * 100).toFixed(1)}% (model estimate)`,
    },
    {
      name: 'Median consumed life <= 0.85',
      passed: scenario.arrivalConsumedLife.p50 <= 0.85,
      detail: `${scenario.arrivalConsumedLife.p50.toFixed(2)} at delivery`,
    },
    {
      name: 'Data reliability >= 60% (or human review)',
      passed: !snapshot.insufficientData,
      detail: `${snapshot.dataCompleteness}% completeness`,
    },
    ...(scenario.blockReasons.length > 0
      ? scenario.blockReasons.map((reason) => ({
          name: 'Scenario hard constraint',
          passed: false,
          detail: reason,
        }))
      : []),
  ];
}

export function standardHumanChecks(
  scenario: ScenarioResult,
  snapshot: TwinSnapshot
): string[] {
  const checks = [
    'Verify physical pulp/cargo temperature with calibrated hand probe before dispatch change.',
    'Visually inspect sample crates for bruising, mold, or off-odors.',
  ];
  if (scenario.id === 'B' || scenario.id === 'D') {
    checks.push(
      'Confirm buyer slot and live mandi unloading capacity at target market.'
    );
  }
  if (scenario.id === 'C') {
    checks.push(
      'Confirm cold-storage chamber pre-cooling temperature and bay availability.'
    );
  }
  if (scenario.id === 'E') {
    checks.push(
      'Mandatory safety inspection and sign-off by an authorised food-safety person before donation release.'
    );
  }
  if (snapshot.insufficientData) {
    checks.push(
      'Telemetry completeness < 60% or > 3h gap: perform full manual inspection before action.'
    );
  }
  return checks;
}
