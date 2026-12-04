'use client';

import { Scale } from 'lucide-react';
import { ASSUMPTIONS } from '@/config/assumptions';
import { SourceBadge } from '@/components/common/SourceBadge';

export function DecisionCentreScreen() {
  const weights = ASSUMPTIONS.defaultWeights;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#E6EEF8]">
            Decision Centre
          </h1>
          <p className="mt-1 text-sm text-[#8FA3BF]">
            Deterministic multi-agent negotiation, hard safety constraint checks,
            weighted ranking, and human approval workflow.
          </p>
        </div>
        <span className="rounded-lg border border-[#4D9CFF]/25 bg-[#4D9CFF]/10 px-3 py-1.5 text-xs text-[#4D9CFF]">
          Scheduled for Phase 4
        </span>
      </div>

      <div className="cg-card space-y-4 p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[#28D7C0]">
            <Scale className="h-5 w-5" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#E6EEF8]">
              Default Optimiser Weights (Ready for Phase 4)
            </h2>
          </div>
          <SourceBadge source="ASSUMED" />
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-white/[0.06] bg-[#0C1729] p-3">
            <div className="text-[11px] text-[#8FA3BF]">Quality</div>
            <div className="mt-1 text-lg font-bold text-[#28D7C0]">
              {(weights.quality * 100).toFixed(0)}%
            </div>
          </div>
          <div className="rounded-lg border border-white/[0.06] bg-[#0C1729] p-3">
            <div className="text-[11px] text-[#8FA3BF]">Economic</div>
            <div className="mt-1 text-lg font-bold text-[#4D9CFF]">
              {(weights.economic * 100).toFixed(0)}%
            </div>
          </div>
          <div className="rounded-lg border border-white/[0.06] bg-[#0C1729] p-3">
            <div className="text-[11px] text-[#8FA3BF]">Energy</div>
            <div className="mt-1 text-lg font-bold text-[#F5B942]">
              {(weights.energy * 100).toFixed(0)}%
            </div>
          </div>
          <div className="rounded-lg border border-white/[0.06] bg-[#0C1729] p-3">
            <div className="text-[11px] text-[#8FA3BF]">Social</div>
            <div className="mt-1 text-lg font-bold text-[#E6EEF8]">
              {(weights.social * 100).toFixed(0)}%
            </div>
          </div>
        </div>

        <p className="text-xs text-[#8FA3BF]">
          Hard constraints (loss probability &le; 25%, median consumed life &le; 0.85,
          chill-injury protection, capacity, data completeness &ge; 60%) always filter
          options before scoring. Human approval is mandatory.
        </p>
      </div>
    </div>
  );
}
