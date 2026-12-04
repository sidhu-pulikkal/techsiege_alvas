'use client';

import { ThermometerSnowflake } from 'lucide-react';
import { COMMODITIES } from '@/config/commodities';
import { SourceBadge } from '@/components/common/SourceBadge';
import { formatISTDateTime } from '@/lib/time';
import { useChillGuardStore } from '@/store/useChillGuardStore';

export function ShipmentTwinScreen() {
  const shipments = useChillGuardStore((s) => s.shipments);
  const selectedShipmentId = useChillGuardStore((s) => s.selectedShipmentId);
  const selected =
    shipments.find((s) => s.id === selectedShipmentId) ?? shipments[0];
  const commodity = COMMODITIES[selected.commodityId];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-[#E6EEF8]">
              Shipment Twin — {selected.id}
            </h1>
            <SourceBadge source="ASSUMED" detail="Seeded configuration" />
          </div>
          <p className="mt-1 text-sm text-[#8FA3BF]">
            {commodity.name} ({selected.quantityKg.toLocaleString('en-IN')} kg) •{' '}
            {selected.origin.name} → {selected.destination.name}
          </p>
        </div>
        <span className="rounded-lg border border-[#4D9CFF]/25 bg-[#4D9CFF]/10 px-3 py-1.5 text-xs text-[#4D9CFF]">
          Virtual IoT Simulator &amp; Charts arrive in Phase 2
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="cg-card p-4">
          <div className="text-xs text-[#8FA3BF]">Target Setpoint</div>
          <div className="mt-1.5 flex items-center gap-2">
            <span className="text-2xl font-bold text-[#28D7C0]">
              {commodity.setpointC}°C
            </span>
            <SourceBadge source="ASSUMED" />
          </div>
          <p className="mt-1 text-xs text-[#8FA3BF]">
            Chill-injury threshold:{' '}
            {commodity.chillInjuryBelowC !== null
              ? `< ${commodity.chillInjuryBelowC}°C (1.5× rate)`
              : 'None'}
          </p>
        </div>

        <div className="cg-card p-4">
          <div className="text-xs text-[#8FA3BF]">Seeded Departure</div>
          <div className="mt-1.5 font-mono text-base font-semibold text-[#E6EEF8]">
            {formatISTDateTime(selected.plannedDeparture)}
          </div>
          <p className="mt-1 text-xs text-[#8FA3BF]">
            Deterministic seed: <span className="font-mono">{selected.seed}</span>
          </p>
        </div>

        <div className="cg-card p-4">
          <div className="text-xs text-[#8FA3BF]">Coordinates</div>
          <div className="mt-1.5 font-mono text-xs text-[#E6EEF8]">
            Origin: {selected.origin.lat.toFixed(4)}, {selected.origin.lon.toFixed(4)}
            <br />
            Dest: {selected.destination.lat.toFixed(4)},{' '}
            {selected.destination.lon.toFixed(4)}
          </div>
        </div>
      </div>

      <div className="cg-card flex flex-col items-start gap-3 p-6">
        <div className="flex items-center gap-2 text-[#28D7C0]">
          <ThermometerSnowflake className="h-5 w-5" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[#E6EEF8]">
            Phase 2 Preview: Live Telemetry, Map &amp; Monte Carlo Forecast
          </h2>
        </div>
        <p className="max-w-2xl text-xs leading-relaxed text-[#8FA3BF]">
          In Phase 2, this screen will display the CARTO dark Leaflet route map
          with the moving simulated vehicle, ECharts cargo temperature &amp; QI
          trajectory charts (with P10–P90 uncertainty bands), data validation
          status, and event buttons (Refrigeration Failure, Delay, Door Open,
          Heat Wave, Sensor Dropout).
        </p>
      </div>
    </div>
  );
}
