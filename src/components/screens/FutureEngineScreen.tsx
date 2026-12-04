'use client';

import { GitBranch } from 'lucide-react';

export function FutureEngineScreen() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#E6EEF8]">
            Food Future Engine
          </h1>
          <p className="mt-1 text-sm text-[#8FA3BF]">
            Simulate and compare Scenarios A–E, Early Intervention Window, and the
            Counterfactual Time Machine.
          </p>
        </div>
        <span className="rounded-lg border border-[#4D9CFF]/25 bg-[#4D9CFF]/10 px-3 py-1.5 text-xs text-[#4D9CFF]">
          Scheduled for Phase 3
        </span>
      </div>

      <div className="cg-card space-y-3 p-6">
        <div className="flex items-center gap-2 text-[#28D7C0]">
          <GitBranch className="h-5 w-5" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[#E6EEF8]">
            Scenarios A–E &amp; Counterfactual Branching (Phase 3)
          </h2>
        </div>
        <ul className="list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-[#8FA3BF]">
          <li>
            <strong className="text-[#E6EEF8]">Scenario A:</strong> Continue route
            (baseline).
          </li>
          <li>
            <strong className="text-[#E6EEF8]">Scenario B:</strong> Reroute to nearest
            suitable alternative mandi market.
          </li>
          <li>
            <strong className="text-[#E6EEF8]">Scenario C:</strong> Cold-storage
            transfer with configurable detour &amp; hold hours.
          </li>
          <li>
            <strong className="text-[#E6EEF8]">Scenario D:</strong> Early partial sale
            at nearest market, rest continues.
          </li>
          <li>
            <strong className="text-[#E6EEF8]">Scenario E:</strong> Food rescue
            allocation (subject to safety inspection &amp; constraints).
          </li>
        </ul>
      </div>
    </div>
  );
}
