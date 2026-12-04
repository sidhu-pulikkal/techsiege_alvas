'use client';

import { HeartHandshake } from 'lucide-react';

export function SocialImpactScreen() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#E6EEF8]">
            Social Impact &amp; Food Rescue
          </h1>
          <p className="mt-1 text-sm text-[#8FA3BF]">
            Fair capacity-constrained allocation to rescue partners, Jain&apos;s
            fairness index, and Measured vs Simulated potential reporting.
          </p>
        </div>
        <span className="rounded-lg border border-[#4D9CFF]/25 bg-[#4D9CFF]/10 px-3 py-1.5 text-xs text-[#4D9CFF]">
          Scheduled for Phase 5
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="cg-card p-5">
          <div className="flex items-center gap-2 text-[#28D7C0]">
            <HeartHandshake className="h-5 w-5" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#E6EEF8]">
              Measured Real-World Impact
            </h2>
          </div>
          <p className="mt-2 text-lg font-semibold text-[#E6EEF8]">None yet</p>
          <p className="mt-1 text-xs leading-relaxed text-[#8FA3BF]">
            ChillGuard is a software-only simulation prototype and does not
            execute real transactions or verify physical delivery yet. Measured
            impact stays empty until real field integrations are connected.
          </p>
        </div>

        <div className="cg-card p-5">
          <h2 className="text-sm font-semibold text-[#E6EEF8]">
            Simulated Potential &amp; Rescue Allocation (Phase 5)
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-[#8FA3BF]">
            In Phase 5, this page will render deterministic{' '}
            <span className="font-semibold text-[#E6EEF8]">
              SAMPLE — unverified
            </span>{' '}
            rescue partners within 3–25 km, max-min fair kg distribution, safety
            inspection steps, and JSON + print-friendly report exports.
          </p>
        </div>
      </div>
    </div>
  );
}
