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
          <h1 className="text-xl font-semibold tracking-tight text-[#E6EEF8]">
            Data, Assumptions &amp; Audit
          </h1>
          <p className="mt-1 text-sm text-[#8FA3BF]">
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#111C30] px-3 py-1.5 text-xs font-medium text-[#E6EEF8] transition hover:border-[#4D9CFF]/40 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[#4D9CFF] ${
                liveLoading ? 'animate-spin' : ''
              }`}
              aria-hidden="true"
            />
            <span>{liveLoading ? 'Refreshing...' : 'Refresh Sources'}</span>
          </button>
          <span className="rounded-lg border border-white/[0.08] bg-[#111C30] px-3 py-1.5 font-mono text-xs text-[#28D7C0]">
            {ASSUMPTIONS.modelVersion}
          </span>
        </div>
      </div>

      {/* Live / Fallback Data Sources */}
      <div className="cg-card overflow-hidden">
        <div className="flex items-center gap-2 border-b border-white/[0.06] px-4 py-3">
          <Database className="h-4 w-4 text-[#4D9CFF]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[#E6EEF8]">
            External &amp; Simulated Data Sources
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
          {chips.map((chip) => (
            <div
              key={chip.key}
              className="rounded-lg border border-white/[0.06] bg-[#0C1729] p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#E6EEF8]">
                  {chip.label}
                </span>
                <SourceBadge source={chip.source} detail={chip.note} />
              </div>
              <p className="mt-1.5 text-xs text-[#E6EEF8]/90">{chip.provider}</p>
              <p className="mt-0.5 text-[11px] text-[#8FA3BF]">{chip.note}</p>
              <p className="mt-1 font-mono text-[11px] text-[#8FA3BF]">
                Updated: {formatISTClock(chip.fetchedAt)}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Commodity Parameters (ASSUMED) */}
      <div className="cg-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-[#E6EEF8]">
              Commodity Shelf-Life Parameters
            </h2>
            <SourceBadge source="ASSUMED" />
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs text-[#F5B942]">
            <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Illustrative parameters — not validated; verify against ICAR/FAO
            post-harvest sources before making any claim.
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/[0.06] bg-[#0C1729] text-[11px] uppercase tracking-wider text-[#8FA3BF]">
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
            <tbody className="divide-y divide-white/[0.05]">
              {COMMODITY_LIST.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-2.5 font-medium text-[#E6EEF8]">
                    {c.name}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[#E6EEF8]">
                    {c.tRefC}°C
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[#E6EEF8]">
                    {c.slRefDays}d
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[#E6EEF8]">
                    {c.q10}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[#28D7C0]">
                    {c.setpointC}°C
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[#E6EEF8]">
                    {c.chillInjuryBelowC !== null
                      ? `< ${c.chillInjuryBelowC}°C (1.5×)`
                      : 'none'}
                  </td>
                  <td className="px-4 py-2.5 text-[#8FA3BF]">{c.priceQueryName}</td>
                  <td className="px-4 py-2.5 font-mono text-[#E6EEF8]">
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
        <div className="cg-card p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#E6EEF8]">
              Economic &amp; Energy Assumptions
            </h2>
            <SourceBadge source="ASSUMED" />
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-y-2 text-xs">
            <dt className="text-[#8FA3BF]">Reefer draw (on)</dt>
            <dd className="font-mono text-[#E6EEF8]">
              {ASSUMPTIONS.economics.reeferKwPerTonne} kW/tonne
            </dd>
            <dt className="text-[#8FA3BF]">Cold storage energy</dt>
            <dd className="font-mono text-[#E6EEF8]">
              {ASSUMPTIONS.economics.coldStorageKwhPerTonneDay} kWh/t-day
            </dd>
            <dt className="text-[#8FA3BF]">Cold storage fee</dt>
            <dd className="font-mono text-[#E6EEF8]">
              ₹{ASSUMPTIONS.economics.coldStorageInrPerTonneDay}/t-d + ₹
              {ASSUMPTIONS.economics.coldStorageHandlingInrPerTonne}/t
            </dd>
            <dt className="text-[#8FA3BF]">Electricity tariff</dt>
            <dd className="font-mono text-[#E6EEF8]">
              ₹{ASSUMPTIONS.economics.electricityInrPerKwh}/kWh
            </dd>
            <dt className="text-[#8FA3BF]">Truck cost / cap.</dt>
            <dd className="font-mono text-[#E6EEF8]">
              ₹{ASSUMPTIONS.economics.truckInrPerKm}/km • 10,000 kg
            </dd>
            <dt className="text-[#8FA3BF]">Storage cap.</dt>
            <dd className="font-mono text-[#E6EEF8]">
              {ASSUMPTIONS.economics.coldStorageCapacityKg.toLocaleString(
                'en-IN'
              )}{' '}
              kg
            </dd>
            <dt className="text-[#8FA3BF]">Grid proxy</dt>
            <dd className="font-mono text-[#E6EEF8]">
              {ASSUMPTIONS.economics.gridEmissionKgCo2ePerKwh} kg CO2e/kWh
            </dd>
          </dl>
        </div>

        <div className="cg-card p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[#F5B942]" />
              <h2 className="text-sm font-semibold text-[#E6EEF8]">
                Hard Safety Constraints &amp; Bands
              </h2>
            </div>
            <SourceBadge source="ASSUMED" />
          </div>
          <ul className="mt-3 space-y-2 text-xs text-[#8FA3BF]">
            <li>
              • Fresh-sale loss prob &le;{' '}
              <span className="font-mono text-[#E6EEF8]">25%</span>
            </li>
            <li>
              • Median consumed life &le;{' '}
              <span className="font-mono text-[#E6EEF8]">0.85</span> (loss
              threshold <span className="font-mono text-[#FF5470]">0.90</span>)
            </li>
            <li>
              • Storage setpoint &ge; commodity chill-injury limit
            </li>
            <li>
              • Food rescue requires authorised safety inspection sign-off
            </li>
            <li>
              • Completeness &ge;{' '}
              <span className="font-mono text-[#E6EEF8]">60%</span> (no &gt;3h
              gap) or marked human review required
            </li>
            <li>
              • Price factors: Good 100%, Watch 80%, At risk 50%, Critical 25%,
              Loss 0%
            </li>
          </ul>
        </div>

        <div className="cg-card p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-[#28D7C0]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#E6EEF8]">
                How Real Sensors Plug In
              </h2>
            </div>
            <span className="rounded border border-white/15 bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#8FA3BF]">
              Future
            </span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[#8FA3BF]">
            Physical IoT probes (MQTT / HTTP webhooks) would emit the exact same{' '}
            <code className="text-[#28D7C0]">Observation</code> schema and
            implement <code className="text-[#E6EEF8]">SensorSource</code>,
            tagging readings with the future{' '}
            <code className="text-[#E6EEF8]">OBSERVED</code> badge. Twin,
            prediction, and decision modules stay unchanged.
          </p>
          <pre className="mt-3 overflow-x-auto rounded-lg border border-white/[0.06] bg-[#080D18] p-3 font-mono text-[11px] text-[#8FA3BF]">
{`{
  timestamp, shipmentId, variable,
  value, unit, sourceType,
  sensorId, validity, confidence
}`}
          </pre>
        </div>
      </div>

      {/* Full Persistent Audit Log */}
      <div className="cg-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-[#28D7C0]" />
            <h2 className="text-sm font-semibold text-[#E6EEF8]">
              Full Operator Decision Audit Log ({auditLog.length})
            </h2>
          </div>
          <span className="text-xs text-[#8FA3BF]">
            Saved locally with snapshot ID, source mix &amp; normalised weights
          </span>
        </div>

        {auditLog.length === 0 ? (
          <div className="p-6 text-xs text-[#8FA3BF]">
            No operator decisions recorded yet. Approve or reject a ranked
            recommendation in <strong>Decision Centre</strong> to record an
            audit entry here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/[0.06] bg-[#0C1729] text-[10px] uppercase tracking-wider text-[#8FA3BF]">
                <tr>
                  <th className="px-3 py-2.5">Timestamp (IST)</th>
                  <th className="px-3 py-2.5">Actor</th>
                  <th className="px-3 py-2.5">Shipment</th>
                  <th className="px-3 py-2.5">Action</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Snapshot &amp; Model</th>
                  <th className="px-3 py-2.5">Source Mix</th>
                  <th className="px-3 py-2.5">Weights (Q/E/En/S)</th>
                  <th className="px-3 py-2.5">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {auditLog.map((rec) => (
                  <tr key={rec.id} className="hover:bg-[#16243E]/30">
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[#E6EEF8]">
                      {formatISTClock(rec.timestamp)}
                    </td>
                    <td className="px-3 py-2.5 text-[#E6EEF8]">{rec.operator}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[#E6EEF8]">
                      {rec.shipmentId}
                    </td>
                    <td className="px-3 py-2.5 text-[#28D7C0]">
                      {rec.chosenScenarioId}: {rec.chosenActionName}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          rec.decisionStatus === 'approved'
                            ? 'bg-[#28D7C0]/20 text-[#28D7C0]'
                            : 'bg-[#FF5470]/20 text-[#FF5470]'
                        }`}
                      >
                        {rec.decisionStatus}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-[#8FA3BF]">
                      {rec.snapshotId} ({rec.modelVersion})
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-[#8FA3BF]">
                      {rec.sourceMix.simulatedPct}%S/{rec.sourceMix.estimatedPct}
                      %E/{rec.sourceMix.liveApiPct}%L
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-[#8FA3BF]">
                      {(rec.weights.quality * 100).toFixed(0)}/
                      {(rec.weights.economic * 100).toFixed(0)}/
                      {(rec.weights.energy * 100).toFixed(0)}/
                      {(rec.weights.social * 100).toFixed(0)}
                    </td>
                    <td className="px-3 py-2.5 text-[#8FA3BF]">{rec.notes}</td>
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
