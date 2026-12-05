'use client';

import { useMemo, useState } from 'react';
import {
  AlertOctagon,
  ChevronDown,
  ChevronUp,
  Clock,
  DoorOpen,
  Flame,
  Gauge,
  Radio,
  Thermometer,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { ASSUMPTIONS } from '@/config/assumptions';
import { COMMODITIES } from '@/config/commodities';
import { SourceBadge } from '@/components/common/SourceBadge';
import { StatusChip } from '@/components/common/StatusChip';
import { QualityTrajectoryChart } from '@/components/charts/QualityTrajectoryChart';
import { TemperatureChart } from '@/components/charts/TemperatureChart';
import { TwinMap } from '@/components/maps/TwinMap';
import { simulate } from '@/lib/simulator';
import {
  addMinutesISO,
  diffMinutes,
  formatDurationHours,
  formatISTClock,
  formatISTTimeOnly,
} from '@/lib/time';
import { buildTwinAnalysis } from '@/lib/twin';
import { FaultLevel } from '@/lib/types';
import { useChillGuardStore } from '@/store/useChillGuardStore';

const FAULT_LEVELS: FaultLevel[] = ['Off', 'Low', 'High'];

export function ShipmentTwinScreen() {
  const shipments = useChillGuardStore((s) => s.shipments);
  const selectedShipmentId = useChillGuardStore((s) => s.selectedShipmentId);
  const simTime = useChillGuardStore((s) => s.simTime);
  const faultLevel = useChillGuardStore((s) => s.faultLevel);
  const weatherByShipment = useChillGuardStore((s) => s.weatherByShipment);
  const pricesByShipment = useChillGuardStore((s) => s.pricesByShipment);

  const addSimEvent = useChillGuardStore((s) => s.addSimEvent);
  const removeSimEvent = useChillGuardStore((s) => s.removeSimEvent);
  const setFaultLevel = useChillGuardStore((s) => s.setFaultLevel);
  const tickSimClock = useChillGuardStore((s) => s.tickSimClock);

  const [jsonOpen, setJsonOpen] = useState(false);

  const shipment =
    shipments.find((s) => s.id === selectedShipmentId) ?? shipments[0];
  const commodity = COMMODITIES[shipment.commodityId];
  const weatherData = weatherByShipment[shipment.id];
  const priceBundle = pricesByShipment[shipment.id];

  const simStepCount = Math.max(
    0,
    Math.floor(
      diffMinutes(simTime, shipment.plannedDeparture) / ASSUMPTIONS.stepMinutes
    )
  );
  const effectiveSimTime = useMemo(
    () =>
      addMinutesISO(
        shipment.plannedDeparture,
        simStepCount * ASSUMPTIONS.stepMinutes
      ),
    [shipment.plannedDeparture, simStepCount]
  );

  const { timeline, snapshot, forecast } = useMemo(() => {
    const tl = simulate(
      shipment,
      shipment.seed,
      shipment.events,
      effectiveSimTime,
      { faultLevel, weatherData }
    );
    const analysis = buildTwinAnalysis(shipment, tl, weatherData);
    return {
      timeline: tl,
      snapshot: analysis.snapshot,
      forecast: analysis.forecast,
    };
  }, [shipment, effectiveSimTime, faultLevel, weatherData]);

  const latestStep = timeline.steps[timeline.steps.length - 1];
  const altMarkets = priceBundle?.alternativeMarkets ?? [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-[#1B2326]">
              Shipment Twin — {shipment.id}
            </h1>
            <StatusChip level={snapshot.riskLevel} />
            <SourceBadge source="SIMULATED" detail="Virtual IoT twin state" />
          </div>
          <p className="tabular-nums mt-1 text-sm text-[#627075]">
            {commodity.name} ({shipment.variety}) •{' '}
            {shipment.quantityKg.toLocaleString('en-IN')} kg •{' '}
            {shipment.origin.name} → {shipment.destination.name} (
            {snapshot.position.distanceCoveredKm}/{shipment.route.distanceKm} km,
            ETA {formatISTTimeOnly(snapshot.eta)} IST)
          </p>
        </div>

        <button
          type="button"
          onClick={() => tickSimClock(6)} // 6 * 300s / 60 = +30 min at 300x, or advance step directly
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#BBD3D7] bg-[#EDF5F6] px-3 text-xs font-medium text-[#153F46] transition-colors hover:bg-[#DCECEF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66]"
        >
          <Clock className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>Step +30 Sim Min</span>
        </button>
      </div>

      {/* Insufficient Data Hard Warning */}
      {snapshot.insufficientData && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-md border border-[#E8BDC5] bg-[#FBECEF] p-4 text-xs text-[#611120]"
        >
          <AlertOctagon className="h-5 w-5 shrink-0 text-[#9F1D35]" strokeWidth={1.75} />
          <div>
            <div className="font-semibold text-[#9F1D35]">
              Insufficient data — human review required
            </div>
            <p className="mt-1 text-[#611120]">
              {timeline.validation.statusMessage}. Completeness is{' '}
              <span className="tabular-nums font-medium">{snapshot.dataCompleteness}%</span>{' '}
              (threshold 60%) with a max gap of{' '}
              <span className="tabular-nums font-medium">{timeline.validation.maxGapMinutes}</span>{' '}
              min. Automated actions cannot proceed without manual operator inspection.
            </p>
          </div>
        </div>
      )}

      {/* Core Twin Telemetry + Uncertainty KPIs */}
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-md border border-[#DDE4E5] bg-[#DDE4E5] sm:grid-cols-2 xl:grid-cols-5">
        <div className="bg-white p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-[#627075]">
            <span className="font-medium">Cargo Temperature</span>
            <SourceBadge source={latestStep?.tempSource ?? 'SIMULATED'} />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="tabular-nums font-mono text-2xl font-semibold text-[#1B2326]">
              {latestStep?.effectiveTempC.toFixed(1)}°C
            </span>
            <span className="tabular-nums text-[11px] text-[#627075]">
              target {commodity.setpointC}°C
            </span>
          </div>
          <div className="tabular-nums mt-1 text-[11px] text-[#627075]">
            Validity: <span className="font-medium text-[#1B2326]">{snapshot.tempValidity}</span>{' '}
            • RH {snapshot.latestHumidity !== null ? `${snapshot.latestHumidity}%` : '—'}
          </div>
        </div>

        <div className="bg-white p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-[#627075]">
            <span className="font-medium">Quality Index (QI)</span>
            <SourceBadge source="ESTIMATED" detail="TTQ model estimate" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="tabular-nums text-2xl font-semibold text-[#1F5C66]">
              {snapshot.qualityIndex.toFixed(1)}
            </span>
            <span className="tabular-nums text-xs text-[#627075]">/ {shipment.initialQuality}</span>
          </div>
          <div className="tabular-nums mt-1 text-[11px] text-[#627075]">
            Arrival P50:{' '}
            <span className="font-mono font-medium text-[#1B2326]">
              {snapshot.arrivalQualityIndex.p50.toFixed(1)}
            </span>{' '}
            (P10 {snapshot.arrivalQualityIndex.p10.toFixed(0)}–P90{' '}
            {snapshot.arrivalQualityIndex.p90.toFixed(0)})
          </div>
        </div>

        <div className="bg-white p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-[#627075]">
            <span className="font-medium">Remaining Shelf Life</span>
            <SourceBadge source="ESTIMATED" detail="200-run Monte Carlo model estimate" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="tabular-nums text-2xl font-semibold text-[#3E667D]">
              {formatDurationHours(snapshot.remainingShelfLifeHours.p50)}
            </span>
            <span className="text-[11px] text-[#627075]">model estimate</span>
          </div>
          <div className="tabular-nums mt-1 text-[11px] text-[#627075]">
            Range:{' '}
            {formatDurationHours(snapshot.remainingShelfLifeHours.p10)} –{' '}
            {formatDurationHours(snapshot.remainingShelfLifeHours.p90)}
          </div>
        </div>

        <div className="bg-white p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-[#627075]">
            <span className="font-medium">Loss Probability</span>
            <SourceBadge source="ESTIMATED" detail="Share of 200 runs with c >= 0.90" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`tabular-nums text-2xl font-semibold ${
                snapshot.lossProbability >= 0.25
                  ? 'text-[#B91C1C]'
                  : snapshot.lossProbability >= 0.1
                    ? 'text-[#9A6700]'
                    : 'text-[#1F7A54]'
              }`}
            >
              {(snapshot.lossProbability * 100).toFixed(1)}%
            </span>
            <span className="text-[11px] text-[#627075]">model estimate</span>
          </div>
          <div className="tabular-nums mt-1 text-[11px] text-[#627075]">
            200 Monte Carlo runs (±{forecast.sensorBiasSigmaC}°C σ)
          </div>
        </div>

        <div className="bg-white p-4 sm:col-span-2 xl:col-span-1">
          <div className="flex items-center justify-between gap-2 text-xs text-[#627075]">
            <span className="font-medium">Data Reliability</span>
            <SourceBadge source="SIMULATED" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="tabular-nums text-2xl font-semibold text-[#1B2326]">
              {snapshot.dataCompleteness}%
            </span>
            <span className="text-[11px] text-[#627075]">completeness</span>
          </div>
          <div className="tabular-nums mt-1 text-[11px] text-[#627075]">
            Mix: {snapshot.sourceMix.simulatedPct}% SIM /{' '}
            {snapshot.sourceMix.estimatedPct}% EST /{' '}
            {snapshot.sourceMix.liveApiPct}% LIVE
          </div>
        </div>
      </div>

      {/* Event Triggers & Sensor Faults Panel */}
      <div className="cg-panel p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#1B2326]">
              Virtual IoT Event &amp; Fault Controls
            </h2>
            <p className="text-xs text-[#627075]">
              Inject simulated cold-chain disruptions at{' '}
              <span className="tabular-nums font-mono font-medium text-[#1B2326]">
                {formatISTClock(simTime)}
              </span>{' '}
              or inject synthetic sensor faults.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-[#627075]">Sensor Faults:</span>
            <div className="inline-flex rounded-md border border-[#DDE4E5] bg-[#F5F7F7] p-0.5">
              {FAULT_LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setFaultLevel(lvl)}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66] ${
                    faultLevel === lvl
                      ? 'bg-[#1F5C66] text-white'
                      : 'text-[#627075] hover:text-[#1B2326]'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              addSimEvent(
                shipment.id,
                'refrigeration_failure',
                360,
                1,
                'Refrigeration Failure (6h)'
              )
            }
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#E8BDC5] bg-[#FBECEF] px-3 text-xs font-medium text-[#9F1D35] transition-colors hover:bg-[#F6DFE4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66]"
          >
            <Thermometer className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Trigger Refrigeration Failure</span>
          </button>

          <button
            type="button"
            onClick={() =>
              addSimEvent(
                shipment.id,
                'transport_delay',
                120,
                1,
                'Transport Delay (+120m)'
              )
            }
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#EBC8AE] bg-[#FDF1E8] px-3 text-xs font-medium text-[#9A4013] transition-colors hover:bg-[#F9E3D4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66]"
          >
            <Gauge className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Trigger 120-min Delay</span>
          </button>

          <button
            type="button"
            onClick={() =>
              addSimEvent(
                shipment.id,
                'door_open',
                15,
                3,
                'Door Open (+3°C bump)'
              )
            }
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#E6D4A6] bg-[#FBF5E4] px-3 text-xs font-medium text-[#855800] transition-colors hover:bg-[#F5EACA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66]"
          >
            <DoorOpen className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Door Open (+3°C)</span>
          </button>

          <button
            type="button"
            onClick={() =>
              addSimEvent(
                shipment.id,
                'heat_wave',
                180,
                6,
                'Heat Wave (Ambient +6°C)'
              )
            }
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#EBC8AE] bg-white px-3 text-xs font-medium text-[#9A4013] transition-colors hover:bg-[#FDF1E8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66]"
          >
            <Flame className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Heat Wave (+6°C)</span>
          </button>

          <button
            type="button"
            onClick={() =>
              addSimEvent(
                shipment.id,
                'sensor_dropout',
                45,
                1,
                'Sensor Dropout (45m)'
              )
            }
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#DDE4E5] bg-white px-3 text-xs font-medium text-[#1B2326] transition-colors hover:bg-[#F5F7F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66]"
          >
            <WifiOff className="h-3.5 w-3.5 text-[#627075]" strokeWidth={1.75} aria-hidden="true" />
            <span>Sensor Dropout (45m)</span>
          </button>
        </div>

        {shipment.events.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2 border-t border-[#DDE4E5] pt-3">
            {shipment.events.map((ev) => (
              <div
                key={ev.id}
                className="inline-flex items-center gap-2 rounded-md border border-[#DDE4E5] bg-[#F5F7F7] px-2.5 py-1 text-xs"
              >
                <SourceBadge source={ev.source} />
                <span className="font-medium text-[#1B2326]">{ev.label}</span>
                <span className="tabular-nums font-mono text-[10px] text-[#627075]">
                  @ {formatISTTimeOnly(ev.startSimTime)}
                </span>
                <button
                  type="button"
                  onClick={() => removeSimEvent(shipment.id, ev.id)}
                  aria-label={`Remove event ${ev.label}`}
                  className="rounded p-0.5 text-[#627075] transition-colors hover:text-[#9F1D35]"
                >
                  <Trash2 className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="cg-panel p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#1B2326]">
                Cargo Temperature &amp; Telemetry Validation
              </h2>
              <p className="text-[11px] text-[#627075]">
                Shaded band: {commodity.setpointC}°C ±1.5°C setpoint window
              </p>
            </div>
            <SourceBadge source="SIMULATED" />
          </div>
          <TemperatureChart
            steps={timeline.steps}
            observations={timeline.observations}
            commodity={commodity}
          />
        </div>

        <div className="cg-panel p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#1B2326]">
                Quality Index Trajectory &amp; Uncertainty Cone
              </h2>
              <p className="text-[11px] text-[#627075]">
                Shaded blue band: P10–P90 Monte Carlo model estimate to arrival
              </p>
            </div>
            <SourceBadge source="ESTIMATED" />
          </div>
          <QualityTrajectoryChart
            steps={timeline.steps}
            forecast={forecast}
            initialQuality={shipment.initialQuality}
          />
        </div>
      </div>

      {/* Map + Why Did Risk Change? + Alternative Markets */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="cg-panel overflow-hidden xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDE4E5] bg-[#F5F7F7]/70 px-4 py-2.5">
            <div className="flex items-center gap-2">
              <Radio className="h-4 w-4 text-[#1F5C66]" strokeWidth={1.75} aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#1B2326]">
                Route Twin &amp; Alternative Mandis
              </h2>
              <SourceBadge source={shipment.route.source} />
            </div>
            <span className="tabular-nums text-[11px] text-[#627075]">
              Last updated: {formatISTTimeOnly(simTime)} IST • Gold diamonds: Top alternative markets
            </span>
          </div>
          <div className="p-3">
            <TwinMap
              shipment={shipment}
              snapshot={snapshot}
              trailCoordinates={timeline.trailCoordinates}
              alternativeMarkets={altMarkets}
            />
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <div className="cg-panel p-3.5">
            <h2 className="text-sm font-semibold text-[#1B2326]">
              Why Did Risk Change?
            </h2>
            <div className="mt-2.5 space-y-2">
              {snapshot.topFactors.map((factor) => (
                <div
                  key={factor.label}
                  className="rounded-md border border-[#DDE4E5] bg-[#F5F7F7] p-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#1B2326]">
                      {factor.label}
                    </span>
                    <span
                      className={`text-[10px] font-semibold uppercase ${
                        factor.impact === 'high'
                          ? 'text-[#9F1D35]'
                          : factor.impact === 'medium'
                            ? 'text-[#9A6700]'
                            : 'text-[#1F7A54]'
                      }`}
                    >
                      {factor.impact} impact
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[#4B585C]">
                    {factor.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="cg-panel flex-1 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#1B2326]">
                Alternative Markets
              </h2>
              <SourceBadge source={priceBundle?.source ?? 'FALLBACK'} />
            </div>
            <div className="mt-2 space-y-1.5">
              {altMarkets.slice(0, 5).map((mkt) => (
                <div
                  key={`${mkt.market}-${mkt.district}`}
                  className="flex items-center justify-between rounded-md border border-[#DDE4E5] bg-[#F5F7F7] px-2.5 py-1.5 text-xs"
                >
                  <div className="min-w-0 pr-2">
                    <div className="truncate font-medium text-[#1B2326]">
                      {mkt.market}
                    </div>
                    <div className="tabular-nums text-[10px] text-[#627075]">
                      {mkt.arrivalDate} • {mkt.scope}
                    </div>
                  </div>
                  <div className="tabular-nums shrink-0 font-mono font-semibold text-[#1F5C66]">
                    ₹{mkt.modalPricePerKg}/kg
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Collapsible Twin-State JSON */}
      <div className="cg-panel overflow-hidden">
        <button
          type="button"
          onClick={() => setJsonOpen(!jsonOpen)}
          className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-[#1B2326] transition-colors hover:bg-[#F5F7F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66]"
        >
          <span>
            Twin-State Snapshot JSON ({snapshot.modelVersion})
          </span>
          {jsonOpen ? (
            <ChevronUp className="h-4 w-4 text-[#627075]" strokeWidth={1.75} />
          ) : (
            <ChevronDown className="h-4 w-4 text-[#627075]" strokeWidth={1.75} />
          )}
        </button>
        {jsonOpen && (
          <pre className="max-h-80 overflow-auto border-t border-[#DDE4E5] bg-[#F5F7F7] p-4 font-mono text-[11px] text-[#1B2326]">
            {JSON.stringify(snapshot, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
}
