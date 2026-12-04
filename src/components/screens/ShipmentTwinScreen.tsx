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
  Snowflake,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { COMMODITIES } from '@/config/commodities';
import { SourceBadge } from '@/components/common/SourceBadge';
import { StatusChip } from '@/components/common/StatusChip';
import { QualityTrajectoryChart } from '@/components/charts/QualityTrajectoryChart';
import { TemperatureChart } from '@/components/charts/TemperatureChart';
import { TwinMap } from '@/components/maps/TwinMap';
import { simulate } from '@/lib/simulator';
import {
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

  const { timeline, snapshot, forecast } = useMemo(() => {
    const tl = simulate(shipment, shipment.seed, shipment.events, simTime, {
      faultLevel,
      weatherData,
    });
    const analysis = buildTwinAnalysis(shipment, tl, weatherData);
    return {
      timeline: tl,
      snapshot: analysis.snapshot,
      forecast: analysis.forecast,
    };
  }, [shipment, simTime, faultLevel, weatherData]);

  const latestStep = timeline.steps[timeline.steps.length - 1];
  const altMarkets = priceBundle?.alternativeMarkets ?? [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-[#E6EEF8]">
              Shipment Twin — {shipment.id}
            </h1>
            <StatusChip level={snapshot.riskLevel} />
            <SourceBadge source="SIMULATED" detail="Virtual IoT twin state" />
          </div>
          <p className="mt-1 text-sm text-[#8FA3BF]">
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
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#4D9CFF]/35 bg-[#4D9CFF]/15 px-3 py-2 text-xs font-semibold text-[#4D9CFF] transition hover:bg-[#4D9CFF]/25"
        >
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Step +30 Sim Min</span>
        </button>
      </div>

      {/* Insufficient Data Hard Warning */}
      {snapshot.insufficientData && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-[#FF5470]/45 bg-[#FF5470]/15 p-4 text-xs text-[#E6EEF8]"
        >
          <AlertOctagon className="h-5 w-5 shrink-0 text-[#FF5470]" />
          <div>
            <div className="font-semibold text-[#FF5470]">
              Insufficient data — human review required
            </div>
            <p className="mt-1 text-[#E6EEF8]/90">
              {timeline.validation.statusMessage}. Completeness is{' '}
              {snapshot.dataCompleteness}% (threshold 60%) with a max gap of{' '}
              {timeline.validation.maxGapMinutes} min. Automated actions cannot
              proceed without manual operator inspection.
            </p>
          </div>
        </div>
      )}

      {/* Core Twin Telemetry + Uncertainty KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <div className="cg-card p-4">
          <div className="flex items-center justify-between text-xs text-[#8FA3BF]">
            <span>Cargo Temperature</span>
            <SourceBadge source={latestStep?.tempSource ?? 'SIMULATED'} />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-[#E6EEF8]">
              {latestStep?.effectiveTempC.toFixed(1)}°C
            </span>
            <span className="text-[11px] text-[#8FA3BF]">
              target {commodity.setpointC}°C
            </span>
          </div>
          <div className="mt-1 text-[11px] text-[#8FA3BF]">
            Validity: <span className="text-[#E6EEF8]">{snapshot.tempValidity}</span>{' '}
            • RH {snapshot.latestHumidity !== null ? `${snapshot.latestHumidity}%` : '—'}
          </div>
        </div>

        <div className="cg-card p-4">
          <div className="flex items-center justify-between text-xs text-[#8FA3BF]">
            <span>Quality Index (QI)</span>
            <SourceBadge source="ESTIMATED" detail="TTQ model estimate" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#28D7C0] cg-glow-teal">
              {snapshot.qualityIndex.toFixed(1)}
            </span>
            <span className="text-xs text-[#8FA3BF]">/ {shipment.initialQuality}</span>
          </div>
          <div className="mt-1 text-[11px] text-[#8FA3BF]">
            Arrival P50:{' '}
            <span className="font-mono text-[#E6EEF8]">
              {snapshot.arrivalQualityIndex.p50.toFixed(1)}
            </span>{' '}
            (P10 {snapshot.arrivalQualityIndex.p10.toFixed(0)}–P90{' '}
            {snapshot.arrivalQualityIndex.p90.toFixed(0)})
          </div>
        </div>

        <div className="cg-card p-4">
          <div className="flex items-center justify-between text-xs text-[#8FA3BF]">
            <span>Remaining Shelf Life</span>
            <SourceBadge source="ESTIMATED" detail="200-run Monte Carlo model estimate" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#4D9CFF] cg-glow-blue">
              {formatDurationHours(snapshot.remainingShelfLifeHours.p50)}
            </span>
            <span className="text-[11px] text-[#8FA3BF]">model estimate</span>
          </div>
          <div className="mt-1 text-[11px] text-[#8FA3BF]">
            Range:{' '}
            {formatDurationHours(snapshot.remainingShelfLifeHours.p10)} –{' '}
            {formatDurationHours(snapshot.remainingShelfLifeHours.p90)}
          </div>
        </div>

        <div className="cg-card p-4">
          <div className="flex items-center justify-between text-xs text-[#8FA3BF]">
            <span>Loss Probability</span>
            <SourceBadge source="ESTIMATED" detail="Share of 200 runs with c >= 0.90" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`text-2xl font-bold ${
                snapshot.lossProbability >= 0.25
                  ? 'text-[#FF5470] cg-glow-critical'
                  : snapshot.lossProbability >= 0.1
                    ? 'text-[#F5B942]'
                    : 'text-[#28D7C0]'
              }`}
            >
              {(snapshot.lossProbability * 100).toFixed(1)}%
            </span>
            <span className="text-[11px] text-[#8FA3BF]">model estimate</span>
          </div>
          <div className="mt-1 text-[11px] text-[#8FA3BF]">
            200 Monte Carlo runs (±{forecast.sensorBiasSigmaC}°C σ)
          </div>
        </div>

        <div className="cg-card p-4">
          <div className="flex items-center justify-between text-xs text-[#8FA3BF]">
            <span>Data Reliability</span>
            <SourceBadge source="SIMULATED" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#E6EEF8]">
              {snapshot.dataCompleteness}%
            </span>
            <span className="text-[11px] text-[#8FA3BF]">completeness</span>
          </div>
          <div className="mt-1 text-[11px] text-[#8FA3BF]">
            Mix: {snapshot.sourceMix.simulatedPct}% SIM /{' '}
            {snapshot.sourceMix.estimatedPct}% EST /{' '}
            {snapshot.sourceMix.liveApiPct}% LIVE
          </div>
        </div>
      </div>

      {/* Event Triggers & Sensor Faults Panel */}
      <div className="cg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#E6EEF8]">
              Virtual IoT Event &amp; Fault Controls
            </h2>
            <p className="text-xs text-[#8FA3BF]">
              Inject simulated cold-chain disruptions at{' '}
              <span className="font-mono text-[#E6EEF8]">
                {formatISTClock(simTime)}
              </span>{' '}
              or inject synthetic sensor faults.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-[#8FA3BF]">Sensor Faults:</span>
            <div className="inline-flex rounded-lg border border-white/[0.08] bg-[#080D18] p-0.5">
              {FAULT_LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setFaultLevel(lvl)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                    faultLevel === lvl
                      ? 'bg-[#4D9CFF] text-[#080D18] font-semibold'
                      : 'text-[#8FA3BF] hover:text-[#E6EEF8]'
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#FF5470]/40 bg-[#FF5470]/15 px-3 py-1.5 text-xs font-semibold text-[#FF5470] transition hover:bg-[#FF5470]/25"
          >
            <Snowflake className="h-3.5 w-3.5" aria-hidden="true" />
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#FF8A4C]/40 bg-[#FF8A4C]/15 px-3 py-1.5 text-xs font-semibold text-[#FF8A4C] transition hover:bg-[#FF8A4C]/25"
          >
            <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#F5B942]/40 bg-[#F5B942]/15 px-3 py-1.5 text-xs font-semibold text-[#F5B942] transition hover:bg-[#F5B942]/25"
          >
            <DoorOpen className="h-3.5 w-3.5" aria-hidden="true" />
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#FF8A4C]/40 bg-[#FF8A4C]/10 px-3 py-1.5 text-xs font-medium text-[#FF8A4C] transition hover:bg-[#FF8A4C]/20"
          >
            <Flame className="h-3.5 w-3.5" aria-hidden="true" />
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-[#E6EEF8] transition hover:bg-white/[0.1]"
          >
            <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sensor Dropout (45m)</span>
          </button>
        </div>

        {shipment.events.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2 border-t border-white/[0.06] pt-3">
            {shipment.events.map((ev) => (
              <div
                key={ev.id}
                className="inline-flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#080D18] px-2.5 py-1 text-xs"
              >
                <SourceBadge source={ev.source} />
                <span className="text-[#E6EEF8]">{ev.label}</span>
                <span className="font-mono text-[10px] text-[#8FA3BF]">
                  @ {formatISTTimeOnly(ev.startSimTime)}
                </span>
                <button
                  type="button"
                  onClick={() => removeSimEvent(shipment.id, ev.id)}
                  aria-label={`Remove event ${ev.label}`}
                  className="rounded p-0.5 text-[#8FA3BF] hover:text-[#FF5470]"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="cg-card p-4">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#E6EEF8]">
                Cargo Temperature &amp; Telemetry Validation
              </h2>
              <p className="text-[11px] text-[#8FA3BF]">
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

        <div className="cg-card p-4">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#E6EEF8]">
                Quality Index Trajectory &amp; Uncertainty Cone
              </h2>
              <p className="text-[11px] text-[#8FA3BF]">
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
        <div className="cg-card overflow-hidden xl:col-span-2">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
            <div className="flex items-center gap-2">
              <Radio className="h-4 w-4 text-[#28D7C0]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#E6EEF8]">
                Route Twin &amp; Alternative Mandis
              </h2>
              <SourceBadge source={shipment.route.source} />
            </div>
            <span className="text-[11px] text-[#8FA3BF]">
              Gold diamonds: Top alternative markets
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

        <div className="flex flex-col gap-4">
          <div className="cg-card p-4">
            <h2 className="text-sm font-semibold text-[#E6EEF8]">
              Why Did Risk Change?
            </h2>
            <div className="mt-3 space-y-2.5">
              {snapshot.topFactors.map((factor) => (
                <div
                  key={factor.label}
                  className="rounded-lg border border-white/[0.06] bg-[#0C1729] p-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#E6EEF8]">
                      {factor.label}
                    </span>
                    <span
                      className={`text-[10px] font-semibold uppercase ${
                        factor.impact === 'high'
                          ? 'text-[#FF5470]'
                          : factor.impact === 'medium'
                            ? 'text-[#F5B942]'
                            : 'text-[#28D7C0]'
                      }`}
                    >
                      {factor.impact} impact
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#8FA3BF]">
                    {factor.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="cg-card flex-1 p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#E6EEF8]">
                Alternative Markets
              </h2>
              <SourceBadge source={priceBundle?.source ?? 'FALLBACK'} />
            </div>
            <div className="mt-2.5 space-y-2">
              {altMarkets.slice(0, 5).map((mkt) => (
                <div
                  key={`${mkt.market}-${mkt.district}`}
                  className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#0C1729] px-3 py-2 text-xs"
                >
                  <div className="min-w-0 pr-2">
                    <div className="truncate font-medium text-[#E6EEF8]">
                      {mkt.market}
                    </div>
                    <div className="text-[10px] text-[#8FA3BF]">
                      {mkt.arrivalDate} • {mkt.scope}
                    </div>
                  </div>
                  <div className="shrink-0 font-mono font-semibold text-[#28D7C0]">
                    ₹{mkt.modalPricePerKg}/kg
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Collapsible Twin-State JSON */}
      <div className="cg-card overflow-hidden">
        <button
          type="button"
          onClick={() => setJsonOpen(!jsonOpen)}
          className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-[#E6EEF8] hover:bg-[#16243E]/40"
        >
          <span>
            Twin-State Snapshot JSON ({snapshot.modelVersion})
          </span>
          {jsonOpen ? (
            <ChevronUp className="h-4 w-4 text-[#8FA3BF]" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[#8FA3BF]" />
          )}
        </button>
        {jsonOpen && (
          <pre className="max-h-80 overflow-auto border-t border-white/[0.06] bg-[#080D18] p-4 font-mono text-[11px] text-[#8FA3BF]">
            {JSON.stringify(snapshot, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
}
