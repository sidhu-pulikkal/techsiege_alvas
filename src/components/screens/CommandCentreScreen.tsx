'use client';

import { ArrowRight, Package, Route, ShieldAlert } from 'lucide-react';
import { ASSUMPTIONS } from '@/config/assumptions';
import { COMMODITIES } from '@/config/commodities';
import { SourceBadge } from '@/components/common/SourceBadge';
import { formatISTDateTime } from '@/lib/time';
import { useChillGuardStore } from '@/store/useChillGuardStore';

export function CommandCentreScreen() {
  const shipments = useChillGuardStore((s) => s.shipments);
  const selectedShipmentId = useChillGuardStore((s) => s.selectedShipmentId);
  const setSelectedShipmentId = useChillGuardStore((s) => s.setSelectedShipmentId);
  const setActiveScreen = useChillGuardStore((s) => s.setActiveScreen);

  const totalKg = shipments.reduce((sum, s) => sum + s.quantityKg, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#E6EEF8]">
            Command Centre
          </h1>
          <p className="mt-1 text-sm text-[#8FA3BF]">
            Fleet overview for perishable cold-chain shipments. Live telemetry,
            fleet map, and risk alerts connect in Phase 2.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-[#4D9CFF]/25 bg-[#4D9CFF]/10 px-3 py-1.5 text-xs text-[#4D9CFF]">
          <span>Phase 1 Foundation — Seeded Fleet Loaded</span>
        </div>
      </div>

      {/* Summary KPI Row (real seeded totals only; live risk counts arrive in Phase 2) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="cg-card p-4">
          <div className="flex items-center justify-between text-xs text-[#8FA3BF]">
            <span>Seeded Shipments</span>
            <SourceBadge source="ASSUMED" detail="Seeded hackathon demo fleet" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#28D7C0] cg-glow-teal">
              {shipments.length}
            </span>
            <span className="text-xs text-[#8FA3BF]">active corridors</span>
          </div>
        </div>

        <div className="cg-card p-4">
          <div className="flex items-center justify-between text-xs text-[#8FA3BF]">
            <span>Cargo Volume</span>
            <SourceBadge source="ASSUMED" detail="Sum of seeded shipment weights" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#E6EEF8]">
              {totalKg.toLocaleString('en-IN')} kg
            </span>
            <span className="text-xs text-[#8FA3BF]">perishable produce</span>
          </div>
        </div>

        <div className="cg-card p-4">
          <div className="flex items-center justify-between text-xs text-[#8FA3BF]">
            <span>Model Engine</span>
            <SourceBadge source="ASSUMED" detail="Fixed TTQ Q10 formula" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-base font-semibold text-[#4D9CFF]">
              {ASSUMPTIONS.modelVersion}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-[#8FA3BF]">
            {ASSUMPTIONS.monteCarloRuns} Monte Carlo runs/forecast (Phase 2)
          </p>
        </div>

        <div className="cg-card p-4">
          <div className="flex items-center justify-between text-xs text-[#8FA3BF]">
            <span>Live Risk &amp; Map</span>
            <ShieldAlert className="h-4 w-4 text-[#8FA3BF]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[#8FA3BF]">
            Telemetry simulation, live OSRM road map, and at-risk KPIs activate
            in <span className="font-medium text-[#E6EEF8]">Phase 2</span>.
          </p>
        </div>
      </div>

      {/* Seeded Shipments Table */}
      <div className="cg-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3">
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 text-[#28D7C0]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#E6EEF8]">
              Seeded Cold-Chain Shipments
            </h2>
          </div>
          <span className="text-xs text-[#8FA3BF]">
            Select a shipment to inspect or preview its Digital Twin
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/[0.06] bg-[#0C1729] text-[11px] uppercase tracking-wider text-[#8FA3BF]">
              <tr>
                <th className="px-2.5 py-2.5">ID</th>
                <th className="px-2.5 py-2.5">Commodity</th>
                <th className="px-2.5 py-2.5">Qty</th>
                <th className="px-2.5 py-2.5">Corridor</th>
                <th className="px-2.5 py-2.5">Departure</th>
                <th className="px-2.5 py-2.5">Route</th>
                <th className="px-2.5 py-2.5">Quality</th>
                <th className="px-2.5 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {shipments.map((sh) => {
                const commodity = COMMODITIES[sh.commodityId];
                const isSelected = sh.id === selectedShipmentId;
                return (
                  <tr
                    key={sh.id}
                    className={`transition ${
                      isSelected ? 'bg-[#16243E]/70' : 'hover:bg-[#16243E]/35'
                    }`}
                  >
                    <td className="whitespace-nowrap px-2.5 py-3 font-mono font-semibold text-[#E6EEF8]">
                      <div>{sh.id}</div>
                      {sh.id === 'CG-2026-0001' && (
                        <span className="mt-0.5 inline-block rounded bg-[#28D7C0]/15 px-1.5 py-0.5 font-sans text-[9px] font-semibold text-[#28D7C0]">
                          HERO DEMO
                        </span>
                      )}
                    </td>
                    <td className="px-2.5 py-3">
                      <div className="font-medium text-[#E6EEF8]">
                        {commodity.name}
                      </div>
                      <div className="text-[11px] text-[#8FA3BF]">
                        {sh.variety} • {commodity.setpointC}°C
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-3 text-[#E6EEF8]">
                      {sh.quantityKg.toLocaleString('en-IN')} kg
                    </td>
                    <td className="px-2.5 py-3">
                      <div className="flex items-center gap-1.5 text-[#E6EEF8]">
                        <Route className="h-3.5 w-3.5 shrink-0 text-[#4D9CFF]" />
                        <span>
                          {sh.origin.name} → {sh.destination.name}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#8FA3BF]">
                        {sh.origin.state} → {sh.destination.state}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-3 font-mono text-[#E6EEF8]">
                      {formatISTDateTime(sh.plannedDeparture)}
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-3">
                      <div className="flex items-center gap-1.5 text-[#E6EEF8]">
                        <span>{sh.route.distanceKm} km</span>
                        <SourceBadge source={sh.route.source} detail={sh.route.note} />
                      </div>
                      <div className="text-[11px] text-[#8FA3BF]">
                        ~{sh.route.durationHours}h @ {sh.route.avgSpeedKmh} km/h
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-3">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-[#28D7C0]">
                          QI {sh.initialQuality}
                        </span>
                        <SourceBadge source="ASSUMED" />
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedShipmentId(sh.id);
                          setActiveScreen('shipment-twin');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#28D7C0]/35 bg-[#28D7C0]/12 px-2.5 py-1.5 text-xs font-medium text-[#28D7C0] transition hover:bg-[#28D7C0]/25"
                      >
                        <span>Inspect Twin</span>
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
