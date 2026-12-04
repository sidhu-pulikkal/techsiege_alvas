'use client';

import {
  ClipboardList,
  Cpu,
  Database,
  Info,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { ASSUMPTIONS } from '@/config/assumptions';
import { COMMODITY_LIST } from '@/config/commodities';
import { SourceBadge } from '@/components/common/SourceBadge';
import { formatISTClock } from '@/lib/time';
import { useChillGuardStore } from '@/store/useChillGuardStore';

export function DataAuditScreen() {
  const sourceStatuses = useChillGuardStore((s) => s.sourceStatuses);
  const auditLog = useChillGuardStore((s) => s.auditLog);
  const liveLoading = useChillGuardStore((s) => s.liveLoading);
  const refreshAllLiveData = useChillGuardStore((s) => s.refreshAllLiveData);
  const chips = Object.values(sourceStatuses);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#1B2326]">
            Data, Assumptions &amp; Audit
          </h1>
          <p className="mt-1 text-sm text-[#627075]">
            Live &amp; fallback source telemetry, editable shelf-life and
            economic assumptions, model version, full operator audit trail, and
            future IoT sensor schema.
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
            <span>{liveLoading ? 'Refreshing...' : 'Refresh Sources'}</span>
          </button>
          <span className="inline-flex h-9 items-center rounded-md border border-[#BBD3D7] bg-[#EDF5F6] px-3 font-mono text-xs font-medium text-[#153F46]">
            {ASSUMPTIONS.modelVersion}
          </span>
        </div>
      </div>

      {/* Live / Fallback Data Sources */}
      <div className="cg-panel overflow-hidden">
        <div className="flex items-center gap-2 border-b border-[#DDE4E5] bg-[#F5F7F7]/70 px-4 py-3">
          <Database className="h-4 w-4 text-[#3E667D]" strokeWidth={1.75} aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[#1B2326]">
            External &amp; Simulated Data Sources
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
          {chips.map((chip) => (
            <div
              key={chip.key}
              className="rounded-md border border-[#DDE4E5] bg-[#F5F7F7] p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#1B2326]">
                  {chip.label}
                </span>
                <SourceBadge source={chip.source} detail={chip.note} />
              </div>
              <p className="mt-1.5 text-xs font-medium text-[#1B2326]">{chip.provider}</p>
              <p className="mt-0.5 text-[11px] text-[#4B585C]">{chip.note}</p>
              <p className="tabular-nums mt-1 font-mono text-[11px] text-[#627075]">
                Updated: {formatISTClock(chip.fetchedAt)}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Commodity Parameters (ASSUMED) */}
      <div className="cg-panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDE4E5] bg-[#F5F7F7]/70 px-4 py-3">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-[#1B2326]">
              Commodity Shelf-Life Parameters
            </h2>
            <SourceBadge source="ASSUMED" />
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9A6700]">
            <Info className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            Illustrative parameters — not validated; verify against ICAR/FAO
            post-harvest sources before making any claim.
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#DDE4E5] bg-[#F5F7F7] text-[11px] font-semibold uppercase tracking-wider text-[#627075]">
              <tr>
                <th className="px-4 py-2.5">Commodity</th>
                <th className="px-4 py-2.5">Tref (°C)</th>
                <th className="px-4 py-2.5">SLref (days)</th>
                <th className="px-4 py-2.5">Q10</th>
                <th className="px-4 py-2.5">Setpoint (°C)</th>
                <th className="px-4 py-2.5">Chill-Injury Below</th>
                <th className="px-4 py-2.5">Price Query</th>
                <th className="px-4 py-2.5">Fallback Price</th>
              </tr>
            </thead>
            <tbody className="tabular-nums divide-y divide-[#DDE4E5]">
              {COMMODITY_LIST.map((c) => (
                <tr key={c.id} className="hover:bg-[#F5F7F7]">
                  <td className="px-4 py-2.5 font-medium text-[#1B2326]">
                    {c.name}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[#1B2326]">
                    {c.tRefC}°C
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[#1B2326]">
                    {c.slRefDays}d
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[#1B2326]">
                    {c.q10}
                  </td>
                  <td className="px-4 py-2.5 font-mono font-semibold text-[#1F5C66]">
                    {c.setpointC}°C
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[#1B2326]">
                    {c.chillInjuryBelowC !== null
                      ? `< ${c.chillInjuryBelowC}°C (1.5×)`
                      : 'none'}
                  </td>
                  <td className="px-4 py-2.5 text-[#4B585C]">{c.priceQueryName}</td>
                  <td className="px-4 py-2.5 font-mono text-[#1B2326]">
                    ₹{c.fallbackPricePerKg}/kg
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Economic Assumptions + Hard Constraints + Future Sensor Card */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="cg-panel p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#1B2326]">
              Economic &amp; Energy Assumptions
            </h2>
            <SourceBadge source="ASSUMED" />
          </div>
          <dl className="tabular-nums mt-3 grid grid-cols-2 gap-y-2 text-xs">
            <dt className="text-[#627075]">Reefer draw (on)</dt>
            <dd className="font-mono text-[#1B2326]">
              {ASSUMPTIONS.economics.reeferKwPerTonne} kW/tonne
            </dd>
            <dt className="text-[#627075]">Cold storage energy</dt>
            <dd className="font-mono text-[#1B2326]">
              {ASSUMPTIONS.economics.coldStorageKwhPerTonneDay} kWh/t-day
            </dd>
            <dt className="text-[#627075]">Cold storage fee</dt>
            <dd className="font-mono text-[#1B2326]">
              ₹{ASSUMPTIONS.economics.coldStorageInrPerTonneDay}/t-d + ₹
              {ASSUMPTIONS.economics.coldStorageHandlingInrPerTonne}/t
            </dd>
            <dt className="text-[#627075]">Electricity tariff</dt>
            <dd className="font-mono text-[#1B2326]">
              ₹{ASSUMPTIONS.economics.electricityInrPerKwh}/kWh
            </dd>
            <dt className="text-[#627075]">Truck cost / cap.</dt>
            <dd className="font-mono text-[#1B2326]">
              ₹{ASSUMPTIONS.economics.truckInrPerKm}/km • 10,000 kg
            </dd>
            <dt className="text-[#627075]">Storage cap.</dt>
            <dd className="font-mono text-[#1B2326]">
              {ASSUMPTIONS.economics.coldStorageCapacityKg.toLocaleString(
                'en-IN'
              )}{' '}
              kg
            </dd>
            <dt className="text-[#627075]">Grid proxy</dt>
            <dd className="font-mono text-[#1B2326]">
              {ASSUMPTIONS.economics.gridEmissionKgCo2ePerKwh} kg CO2e/kWh
            </dd>
          </dl>
        </div>

        <div className="cg-panel p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[#9A6700]" strokeWidth={1.75} />
              <h2 className="text-sm font-semibold text-[#1B2326]">
                Hard Safety Constraints &amp; Bands
              </h2>
            </div>
            <SourceBadge source="ASSUMED" />
          </div>
          <ul className="tabular-nums mt-3 space-y-2 text-xs text-[#4B585C]">
            <li>
              • Fresh-sale loss prob &le;{' '}
              <span className="font-mono font-semibold text-[#1B2326]">25%</span>
            </li>
            <li>
              • Median consumed life &le;{' '}
              <span className="font-mono font-semibold text-[#1B2326]">0.85</span> (loss
              threshold <span className="font-mono font-semibold text-[#9F1D35]">0.90</span>)
            </li>
            <li>
              • Storage setpoint &ge; commodity chill-injury limit
            </li>
            <li>
              • Food rescue requires authorised safety inspection sign-off
            </li>
            <li>
              • Completeness &ge;{' '}
              <span className="font-mono font-semibold text-[#1B2326]">60%</span> (no &gt;3h
              gap) or marked human review required
            </li>
            <li>
              • Price factors: Good 100%, Watch 80%, At risk 50%, Critical 25%,
              Loss 0%
            </li>
          </ul>
        </div>

        <div className="cg-panel p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-[#1F5C66]" strokeWidth={1.75} aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#1B2326]">
                How Real Sensors Plug In
              </h2>
            </div>
            <span className="rounded border border-[#DDE4E5] bg-[#F5F7F7] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#4B585C]">
              Future
            </span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[#4B585C]">
            Physical IoT probes (MQTT / HTTP webhooks) would emit the exact same{' '}
            <code className="rounded bg-[#EDF5F6] px-1 py-0.5 text-[#153F46]">Observation</code> schema and
            implement <code className="rounded bg-[#F5F7F7] px-1 py-0.5 text-[#1B2326]">SensorSource</code>,
            tagging readings with the future{' '}
            <code className="rounded bg-[#F5F7F7] px-1 py-0.5 text-[#1B2326]">OBSERVED</code> badge. Twin,
            prediction, and decision modules stay unchanged.
          </p>
          <pre className="mt-3 overflow-x-auto rounded-md border border-[#DDE4E5] bg-[#F5F7F7] p-3 font-mono text-[11px] text-[#1B2326]">
{`{
  timestamp, shipmentId, variable,
  value, unit, sourceType,
  sensorId, validity, confidence
}`}
          </pre>
        </div>
      </div>

      {/* Full Persistent Audit Log */}
      <div className="cg-panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDE4E5] bg-[#F5F7F7]/70 px-4 py-3">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-[#1F5C66]" strokeWidth={1.75} />
            <h2 className="text-sm font-semibold text-[#1B2326]">
              Full Operator Decision Audit Log ({auditLog.length})
            </h2>
          </div>
          <span className="text-xs text-[#627075]">
            Saved locally with snapshot ID, source mix &amp; normalised weights
          </span>
        </div>

        {auditLog.length === 0 ? (
          <div className="p-6 text-xs text-[#627075]">
            No operator decisions recorded yet. Approve or reject a ranked
            recommendation in <strong className="text-[#1B2326]">Decision Centre</strong> to record an
            audit entry here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px]">
              <thead className="border-b border-[#DDE4E5] bg-[#F5F7F7] text-[10px] font-semibold uppercase tracking-wider text-[#627075]">
                <tr>
                  <th className="px-2.5 py-2">Timestamp (IST)</th>
                  <th className="px-2.5 py-2">Actor</th>
                  <th className="px-2.5 py-2">Shipment</th>
                  <th className="px-2.5 py-2">Action</th>
                  <th className="px-2.5 py-2">Status</th>
                  <th className="px-2.5 py-2">Snapshot &amp; Model</th>
                  <th className="px-2.5 py-2">Source Mix</th>
                  <th className="px-2.5 py-2">Weights (Q/E/En/S)</th>
                  <th className="px-2.5 py-2">Notes</th>
                </tr>
              </thead>
              <tbody className="tabular-nums divide-y divide-[#DDE4E5]">
                {auditLog.map((rec) => (
                  <tr key={rec.id} className="transition-colors hover:bg-[#F5F7F7]">
                    <td className="whitespace-nowrap px-2.5 py-2 font-mono text-[#1B2326]">
                      {formatISTClock(rec.timestamp)}
                    </td>
                    <td className="px-2.5 py-2 text-[#1B2326]">{rec.operator}</td>
                    <td className="whitespace-nowrap px-2.5 py-2 font-mono text-[#1B2326]">
                      {rec.shipmentId}
                    </td>
                    <td className="px-2.5 py-2 font-medium text-[#153F46]">
                      {rec.chosenScenarioId}: {rec.chosenActionName}
                    </td>
                    <td className="px-2.5 py-2">
                      <span
                        className={`rounded border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          rec.decisionStatus === 'approved'
                            ? 'border-[#B6DFCD] bg-[#E8F5EE] text-[#175B3E]'
                            : 'border-[#E8BDC5] bg-[#FBECEF] text-[#9F1D35]'
                        }`}
                      >
                        {rec.decisionStatus}
                      </span>
                    </td>
                    <td className="px-2.5 py-2 font-mono text-[11px] text-[#627075]">
                      {rec.snapshotId} ({rec.modelVersion})
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2 font-mono text-[11px] text-[#627075]">
                      {rec.sourceMix.simulatedPct}%S/{rec.sourceMix.estimatedPct}
                      %E/{rec.sourceMix.liveApiPct}%L
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2 font-mono text-[11px] text-[#627075]">
                      {(rec.weights.quality * 100).toFixed(0)}/
                      {(rec.weights.economic * 100).toFixed(0)}/
                      {(rec.weights.energy * 100).toFixed(0)}/
                      {(rec.weights.social * 100).toFixed(0)}
                    </td>
                    <td className="px-2.5 py-2 text-[#4B585C]">{rec.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
