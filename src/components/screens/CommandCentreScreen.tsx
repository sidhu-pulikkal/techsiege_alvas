'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Compass,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { ASSUMPTIONS } from '@/config/assumptions';
import { COMMODITIES } from '@/config/commodities';
import { NewShipmentDialog } from '@/components/common/NewShipmentDialog';
import { SourceBadge } from '@/components/common/SourceBadge';
import { StatusChip } from '@/components/common/StatusChip';
import { Sparkline } from '@/components/charts/Sparkline';
import { FleetMap } from '@/components/maps/FleetMap';
import { getBandPriceFactor } from '@/lib/shelfLife';
import { simulate } from '@/lib/simulator';
import { addMinutesISO, diffMinutes, formatISTTimeOnly } from '@/lib/time';
import { buildTwinSnapshot } from '@/lib/twin';
import { RiskLevel } from '@/lib/types';
import { useChillGuardStore } from '@/store/useChillGuardStore';

const RISK_SPARKLINE_COLOR: Record<RiskLevel, string> = {
  Good: '#1F7A54',
  Watch: '#9A6700',
  'At risk': '#C05621',
  Critical: '#B91C1C',
};

export function CommandCentreScreen() {
  const shipments = useChillGuardStore((s) => s.shipments);
  const selectedShipmentId = useChillGuardStore((s) => s.selectedShipmentId);
  const simTime = useChillGuardStore((s) => s.simTime);
  const faultLevel = useChillGuardStore((s) => s.faultLevel);
  const weatherByShipment = useChillGuardStore((s) => s.weatherByShipment);
  const pricesByShipment = useChillGuardStore((s) => s.pricesByShipment);
  const liveLoading = useChillGuardStore((s) => s.liveLoading);

  const setSelectedShipmentId = useChillGuardStore((s) => s.setSelectedShipmentId);
  const setActiveScreen = useChillGuardStore((s) => s.setActiveScreen);
  const refreshAllLiveData = useChillGuardStore((s) => s.refreshAllLiveData);

  const [newDialogOpen, setNewDialogOpen] = useState(false);

  // Quantize simTime to 5-minute step buckets so 1x playback doesn't re-run Monte Carlo every 1s
  const simBucketKey = shipments
    .map((sh) => {
      const steps = Math.max(
        0,
        Math.floor(
          diffMinutes(simTime, sh.plannedDeparture) / ASSUMPTIONS.stepMinutes
        )
      );
      return `${sh.id}:${steps}`;
    })
    .join('|');

  const fleetStates = useMemo(() => {
    return shipments.map((shipment) => {
      const steps = Math.max(
        0,
        Math.floor(
          diffMinutes(simTime, shipment.plannedDeparture) / ASSUMPTIONS.stepMinutes
        )
      );
      const bucketTime = addMinutesISO(
        shipment.plannedDeparture,
        steps * ASSUMPTIONS.stepMinutes
      );
      const weather = weatherByShipment[shipment.id];
      const timeline = simulate(
        shipment,
        shipment.seed,
        shipment.events,
        bucketTime,
        {
          faultLevel,
          weatherData: weather,
        }
      );
      const snapshot = buildTwinSnapshot(shipment, timeline, weather);
      const commodity = COMMODITIES[shipment.commodityId];
      const priceBundle = pricesByShipment[shipment.id];
      const modalPrice =
        priceBundle?.primaryMarket?.modalPricePerKg ?? commodity.fallbackPricePerKg;
      const priceSource = priceBundle?.source ?? 'FALLBACK';

      const fullValueInr = shipment.quantityKg * modalPrice;
      const projectedFactor = getBandPriceFactor(
        snapshot.arrivalQualityIndex.p50,
        snapshot.arrivalConsumedLife.p50
      );
      const valueAtRiskInr = Math.max(
        0,
        Math.round(fullValueInr * (1 - projectedFactor))
      );

      return {
        shipment,
        timeline,
        snapshot,
        commodity,
        modalPrice,
        priceSource,
        valueAtRiskInr,
      };
    });
    // simBucketKey already captures step-level transitions across all shipments
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shipments, simBucketKey, faultLevel, weatherByShipment, pricesByShipment]);

  const mapItems = useMemo(
    () =>
      fleetStates.map((f) => ({
        shipment: f.shipment,
        snapshot: f.snapshot,
      })),
    [fleetStates]
  );

  const atRiskShipments = fleetStates.filter(
    (f) => f.snapshot.riskLevel !== 'Good' || f.snapshot.lossProbability >= 0.2
  );
  const kgExposed = fleetStates
    .filter(
      (f) =>
        f.snapshot.riskLevel !== 'Good' || f.snapshot.lossProbability >= 0.15
    )
    .reduce((sum, f) => sum + f.shipment.quantityKg, 0);
  const totalValueAtRiskInr = fleetStates.reduce(
    (sum, f) => sum + f.valueAtRiskInr,
    0
  );

  // Alert feed generated cleanly from active events, risk thresholds, and validation checks
  const alerts = useMemo(() => {
    const list: {
      id: string;
      shipmentId: string;
      severity: 'critical' | 'warning' | 'info';
      title: string;
      detail: string;
    }[] = [];

    for (const item of fleetStates) {
      const { shipment, snapshot } = item;
      if (snapshot.insufficientData) {
        list.push({
          id: `insuff-${shipment.id}`,
          shipmentId: shipment.id,
          severity: 'critical',
          title: `${shipment.id}: Insufficient data — human review required`,
          detail: `Telemetry completeness ${snapshot.dataCompleteness}% (below 60% threshold or >3h gap).`,
        });
      }
      if (snapshot.lossProbability >= 0.25) {
        list.push({
          id: `loss-${shipment.id}`,
          shipmentId: shipment.id,
          severity: 'critical',
          title: `${shipment.id}: Elevated arrival loss estimate (${Math.round(
            snapshot.lossProbability * 100
          )}%)`,
          detail: `Projected arrival QI P50 is ${snapshot.arrivalQualityIndex.p50.toFixed(
            1
          )}. Inspect Digital Twin or compare scenarios.`,
        });
      }
      for (const ev of snapshot.activeEvents) {
        list.push({
          id: ev.id,
          shipmentId: shipment.id,
          severity: ev.type === 'refrigeration_failure' ? 'critical' : 'warning',
          title: `${shipment.id}: ${ev.label}`,
          detail: `Active simulated event (${ev.durationMinutes} min). Started at ${formatISTTimeOnly(
            ev.startSimTime
          )} IST.`,
        });
      }
    }

    if (list.length === 0) {
      list.push({
        id: 'fleet-nominal',
        shipmentId: shipments[0]?.id ?? 'CG-2026-0001',
        severity: 'info',
        title: 'All monitored cold-chain corridors nominal',
        detail:
          'Trigger a Refrigeration Failure or Delay in Shipment Twin to watch risk escalate.',
      });
    }
    return list;
  }, [fleetStates, shipments]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#1B2326]">
            Command Centre
          </h1>
          <p className="mt-1 text-sm text-[#627075]">
            Live fleet digital twins combining Virtual IoT telemetry with OSRM
            routing, OpenWeatherMap forecasts, and Agmarknet mandi prices.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void refreshAllLiveData()}
            disabled={liveLoading}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#DDE4E5] bg-white px-3 text-xs font-medium text-[#1B2326] transition-colors hover:bg-[#F5F7F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66] disabled:opacity-55"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[#3E667D] ${
                liveLoading ? 'animate-spin' : ''
              }`}
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>{liveLoading ? 'Refreshing Live APIs...' : 'Refresh Live Data'}</span>
          </button>
          <button
            type="button"
            onClick={() => setNewDialogOpen(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#1F5C66] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#153F46] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66]"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>New Shipment</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-md border border-[#DDE4E5] bg-[#DDE4E5] sm:grid-cols-2 xl:grid-cols-4">
        <div className="bg-white p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-[#627075]">
            <span className="font-medium">Active Shipments</span>
            <SourceBadge source="SIMULATED" detail="Active virtual IoT twins" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="tabular-nums text-2xl font-semibold text-[#1F5C66]">
              {shipments.length}
            </span>
            <span className="tabular-nums text-xs text-[#627075]">
              {shipments
                .reduce((s, sh) => s + sh.quantityKg, 0)
                .toLocaleString('en-IN')}{' '}
              kg total
            </span>
          </div>
        </div>

        <div className="bg-white p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-[#627075]">
            <span className="font-medium">At-Risk / Watch Count</span>
            <SourceBadge source="ESTIMATED" detail="Model estimate from TTQ engine" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`tabular-nums text-2xl font-semibold ${
                atRiskShipments.length > 0 ? 'text-[#B91C1C]' : 'text-[#1F7A54]'
              }`}
            >
              {atRiskShipments.length}
            </span>
            <span className="text-xs text-[#627075]">
              shipments needing attention
            </span>
          </div>
        </div>

        <div className="bg-white p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-[#627075]">
            <span className="font-medium">Cargo Exposed (kg)</span>
            <SourceBadge source="ESTIMATED" detail="Model estimate" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="tabular-nums text-2xl font-semibold text-[#9A6700]">
              {kgExposed.toLocaleString('en-IN')} kg
            </span>
            <span className="text-xs text-[#627075]">model estimate</span>
          </div>
        </div>

        <div className="bg-white p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-[#627075]">
            <span className="font-medium">Value at Risk (₹)</span>
            <SourceBadge
              source={fleetStates[0]?.priceSource ?? 'FALLBACK'}
              detail="Based on market modal price × quality band discount"
            />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="tabular-nums text-2xl font-semibold text-[#1B2326]">
              ₹{totalValueAtRiskInr.toLocaleString('en-IN')}
            </span>
            <span className="text-xs text-[#627075]">model estimate</span>
          </div>
        </div>
      </div>

      {/* Fleet Map + Alerts / Recommendations */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="cg-panel overflow-hidden xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDE4E5] bg-[#F5F7F7]/70 px-4 py-2.5">
            <div className="flex items-center gap-2">
              <Compass className="h-4 w-4 text-[#1F5C66]" strokeWidth={1.75} aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#1B2326]">
                Live Fleet Corridors
              </h2>
              <SourceBadge source="SIMULATED" detail="Vehicle GPS is simulated" />
            </div>
            <span className="tabular-nums text-[11px] text-[#627075]">
              Last updated: {formatISTTimeOnly(simTime)} IST • Click a vehicle marker to focus
            </span>
          </div>
          <div className="p-3">
            <FleetMap
              items={mapItems}
              selectedShipmentId={selectedShipmentId}
              onSelectShipment={(id) => setSelectedShipmentId(id)}
            />
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <div className="cg-panel flex-1 p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-[#9A6700]" strokeWidth={1.75} aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[#1B2326]">
                  Alert Feed
                </h2>
              </div>
              <span className="tabular-nums text-[11px] font-medium text-[#627075]">
                {alerts.length} active
              </span>
            </div>
            <div className="mt-3 max-h-48 space-y-2 overflow-y-auto pr-1">
              {alerts.map((al) => (
                <button
                  key={al.id}
                  type="button"
                  onClick={() => {
                    setSelectedShipmentId(al.shipmentId);
                    setActiveScreen('shipment-twin');
                  }}
                  className={`w-full rounded-md border p-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66] ${
                    al.severity === 'critical'
                      ? 'border-[#E8BDC5] bg-[#FBECEF] hover:bg-[#F6DFE4]'
                      : al.severity === 'warning'
                        ? 'border-[#E6D4A6] bg-[#FBF5E4] hover:bg-[#F5EACA]'
                        : 'border-[#DDE4E5] bg-[#F5F7F7] hover:bg-[#EDF1F1]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1B2326]">
                    {al.severity !== 'info' && (
                      <AlertTriangle
                        className={`h-3.5 w-3.5 shrink-0 ${
                          al.severity === 'critical'
                            ? 'text-[#9F1D35]'
                            : 'text-[#9A6700]'
                        }`}
                        strokeWidth={1.75}
                      />
                    )}
                    <span className="truncate">{al.title}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#4B585C]">{al.detail}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="cg-panel p-4">
            <h2 className="text-sm font-semibold text-[#1B2326]">
              Top Recommendations
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#4B585C]">
              {atRiskShipments.length > 0
                ? `${atRiskShipments[0].shipment.id} shows ${atRiskShipments[0].snapshot.riskLevel} status (loss probability ${Math.round(
                    atRiskShipments[0].snapshot.lossProbability * 100
                  )}% model estimate). Open Shipment Twin to inspect telemetry or run Future Engine in Phase 3.`
                : 'No urgent cold-chain breaches detected. Select CG-2026-0001 and trigger a simulated failure in Shipment Twin to evaluate interventions.'}
            </p>
            <button
              type="button"
              onClick={() => {
                if (atRiskShipments.length > 0) {
                  setSelectedShipmentId(atRiskShipments[0].shipment.id);
                }
                setActiveScreen('shipment-twin');
              }}
              className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-md border border-[#BBD3D7] bg-[#EDF5F6] px-3 text-xs font-medium text-[#153F46] transition-colors hover:bg-[#DCECEF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66]"
            >
              <span>Inspect Selected Twin</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Shipments Table */}
      <div className="cg-panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDE4E5] bg-[#F5F7F7]/70 px-4 py-3">
          <h2 className="text-sm font-semibold text-[#1B2326]">
            Active Perishable Shipments
          </h2>
          <span className="text-xs text-[#627075]">
            Click any shipment to open live telemetry &amp; uncertainty forecast
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#DDE4E5] bg-[#F5F7F7] text-[11px] font-semibold uppercase tracking-wider text-[#627075]">
              <tr>
                <th className="px-3 py-2.5">ID</th>
                <th className="px-3 py-2.5">Commodity</th>
                <th className="px-3 py-2.5">Corridor</th>
                <th className="px-3 py-2.5">Temp</th>
                <th className="px-3 py-2.5">Current QI</th>
                <th className="px-3 py-2.5">QI Trend</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">ETA (IST)</th>
                <th className="px-3 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DDE4E5]">
              {fleetStates.map(({ shipment, timeline, snapshot, commodity }) => {
                const isSelected = shipment.id === selectedShipmentId;
                const sparkValues = timeline.steps.map((s) => s.qualityIndex);
                return (
                  <tr
                    key={shipment.id}
                    className={`transition-colors ${
                      isSelected ? 'bg-[#EDF5F6]/70' : 'hover:bg-[#F5F7F7]'
                    }`}
                  >
                    <td className="whitespace-nowrap px-3 py-3 font-mono font-semibold text-[#1B2326]">
                      <div>{shipment.id}</div>
                      {shipment.id === 'CG-2026-0001' && (
                        <span className="mt-0.5 inline-block rounded border border-[#BBD3D7] bg-[#EDF5F6] px-1.5 py-0.5 font-sans text-[9px] font-semibold text-[#153F46]">
                          HERO DEMO
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-medium text-[#1B2326]">
                        {commodity.name}
                      </div>
                      <div className="tabular-nums text-[11px] text-[#627075]">
                        {shipment.quantityKg.toLocaleString('en-IN')} kg • Setpoint{' '}
                        {commodity.setpointC}°C
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="text-[#1B2326]">
                        {shipment.origin.name} → {shipment.destination.name}
                      </div>
                      <div className="tabular-nums mt-0.5 flex items-center gap-1.5 text-[11px] text-[#627075]">
                        <span>
                          {snapshot.position.distanceCoveredKm}/
                          {shipment.route.distanceKm} km
                        </span>
                        <SourceBadge source={shipment.route.source} />
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <div className="tabular-nums font-mono font-semibold text-[#1B2326]">
                        {snapshot.latestTemp !== null
                          ? `${snapshot.latestTemp.toFixed(1)}°C`
                          : 'Missing'}
                      </div>
                      <div className="mt-0.5">
                        <SourceBadge
                          source={
                            timeline.steps[timeline.steps.length - 1]?.tempSource ??
                            'SIMULATED'
                          }
                        />
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <div className="tabular-nums font-mono font-semibold text-[#1B2326]">
                        {snapshot.qualityIndex.toFixed(1)}
                      </div>
                      <div className="tabular-nums text-[10px] text-[#627075]">
                        Loss {Math.round(snapshot.lossProbability * 100)}% est.
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <Sparkline
                        values={sparkValues}
                        color={RISK_SPARKLINE_COLOR[snapshot.riskLevel]}
                      />
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <StatusChip level={snapshot.riskLevel} />
                    </td>
                    <td className="tabular-nums whitespace-nowrap px-3 py-3 font-mono text-[#1B2326]">
                      <div>{formatISTTimeOnly(snapshot.eta)} IST</div>
                      <div className="text-[10px] text-[#627075]">
                        {snapshot.speedKmh} km/h
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedShipmentId(shipment.id);
                          setActiveScreen('shipment-twin');
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-[#BBD3D7] bg-white px-2.5 text-xs font-medium text-[#153F46] transition-colors hover:bg-[#EDF5F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66]"
                      >
                        <span>Inspect Twin</span>
                        <ArrowRight className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <NewShipmentDialog
        open={newDialogOpen}
        onClose={() => setNewDialogOpen(false)}
      />
    </div>
  );
}
