'use client';

import { useDeferredValue, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  HeartHandshake,
  MapPin,
  Printer,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import { ASSUMPTIONS } from '@/config/assumptions';
import { COMMODITIES } from '@/config/commodities';
import { SourceBadge } from '@/components/common/SourceBadge';
import { RescueMap } from '@/components/maps/RescueMap';
import {
  computeEarlyInterventionWindow,
  evaluateScenarios,
} from '@/lib/futureEngine';
import { resolveShipmentMarkets } from '@/lib/markets';
import { rankScenarios } from '@/lib/optimiser';
import {
  allocateRescueMaxMin,
  computeSimulatedImpact,
  generateSampleRescuePartners,
} from '@/lib/rescue';
import { simulate } from '@/lib/simulator';
import { addMinutesISO, diffMinutes, formatISTClock } from '@/lib/time';
import { buildTwinSnapshot } from '@/lib/twin';
import { useChillGuardStore } from '@/store/useChillGuardStore';

export function SocialImpactScreen() {
  const shipments = useChillGuardStore((s) => s.shipments);
  const selectedShipmentId = useChillGuardStore((s) => s.selectedShipmentId);
  const simTime = useChillGuardStore((s) => s.simTime);
  const faultLevel = useChillGuardStore((s) => s.faultLevel);
  const weatherByShipment = useChillGuardStore((s) => s.weatherByShipment);
  const pricesByShipment = useChillGuardStore((s) => s.pricesByShipment);
  const scenarioParams = useChillGuardStore((s) => s.scenarioParams);
  const weights = useChillGuardStore((s) => s.weights);
  const auditLog = useChillGuardStore((s) => s.auditLog);

  const setScenarioParams = useChillGuardStore((s) => s.setScenarioParams);

  const [maxDistanceKm, setMaxDistanceKm] = useState(25);

  const shipment =
    shipments.find((s) => s.id === selectedShipmentId) ?? shipments[0];
  const commodity = COMMODITIES[shipment.commodityId];
  const weatherData = weatherByShipment[shipment.id];
  const priceBundle = pricesByShipment[shipment.id];
  const marketSummary = useMemo(
    () => resolveShipmentMarkets(shipment, priceBundle),
    [shipment, priceBundle]
  );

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

  const deferredParams = useDeferredValue(scenarioParams);

  const { snapshot, scenarios, windowMinutes, partners } = useMemo(() => {
    const tl = simulate(
      shipment,
      shipment.seed,
      shipment.events,
      effectiveSimTime,
      { faultLevel, weatherData }
    );
    const snap = buildTwinSnapshot(shipment, tl, weatherData);
    const engineInput = {
      shipment,
      timeline: tl,
      snapshot: snap,
      primaryMarket: marketSummary.primaryMarket,
      alternativeMarkets: marketSummary.alternativeMarkets,
      params: deferredParams,
      weatherData,
    };
    const scList = evaluateScenarios(engineInput);
    const windowRes = computeEarlyInterventionWindow(engineInput);
    const partnerList = generateSampleRescuePartners(
      shipment.id,
      snap.position.lat,
      snap.position.lon,
      shipment.seed
    );
    return {
      snapshot: snap,
      scenarios: scList,
      windowMinutes: windowRes.windowMinutes,
      partners: partnerList,
    };
  }, [
    shipment,
    effectiveSimTime,
    faultLevel,
    weatherData,
    marketSummary,
    deferredParams,
  ]);

  const { allocation, impact, latestAudit } = useMemo(() => {
    const opt = rankScenarios(scenarios, weights);
    const baseline = scenarios[0];
    const matchingAudit = auditLog.find((a) => a.shipmentId === shipment.id) ?? null;
    const chosenScenario =
      (matchingAudit
        ? scenarios.find((s) => s.id === matchingAudit.chosenScenarioId)
        : null) ??
      opt.ranked[0]?.scenario ??
      scenarios[4] ??
      baseline;

    const requestedRescueKg = Math.round(
      shipment.quantityKg * deferredParams.rescueFraction
    );

    const alloc = allocateRescueMaxMin({
      requestedKg: requestedRescueKg,
      partners,
      maxDistanceKm,
      commodityId: shipment.commodityId,
      safetyInspected: deferredParams.rescueSafetyInspected,
      consumedLife: snapshot.consumedLife,
      insufficientData: snapshot.insufficientData,
    });

    const impactOut = computeSimulatedImpact({
      snapshot,
      baselineScenario: baseline,
      comparisonScenario: chosenScenario,
      allocation: alloc,
      decisionLeadTimeMinutes: windowMinutes,
    });

    return {
      allocation: alloc,
      impact: impactOut,
      latestAudit: matchingAudit,
    };
  }, [
    scenarios,
    weights,
    auditLog,
    shipment,
    deferredParams.rescueFraction,
    deferredParams.rescueSafetyInspected,
    partners,
    maxDistanceKm,
    snapshot,
    windowMinutes,
  ]);

  const handleDownloadJson = () => {
    const reportPayload = {
      exportedAt: new Date().toISOString(),
      modelVersion: snapshot.modelVersion,
      notice:
        'Simulated environment — sensor and GPS data are generated by ChillGuard Virtual IoT engine. Rescue partners are SAMPLE — unverified.',
      shipmentId: shipment.id,
      commodity: commodity.name,
      quantityKg: shipment.quantityKg,
      snapshot,
      latestDecisionAudit: latestAudit,
      rescueAllocation: allocation,
      impact,
    };

    const blob = new Blob([JSON.stringify(reportPayload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chillguard-impact-${shipment.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header + Export Buttons */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-[#1B2326]">
              Social Impact &amp; Food Rescue — {shipment.id}
            </h1>
            <SourceBadge source="ESTIMATED" detail="Simulated potential only" />
          </div>
          <p className="mt-1 text-sm text-[#627075]">
            Capacity-constrained max-min fair allocation across nearby{' '}
            <strong className="font-semibold text-[#9A6700]">SAMPLE — unverified</strong>{' '}
            rescue partners. Impact figures reflect simulated potential only.
          </p>
        </div>

        <div className="no-print flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#DDE4E5] bg-white px-3 text-xs font-medium text-[#1B2326] transition-colors hover:bg-[#F5F7F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66]"
          >
            <Printer className="h-3.5 w-3.5 text-[#3E667D]" strokeWidth={1.75} aria-hidden="true" />
            <span>Print Report</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#1F5C66] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#153F46] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66]"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Download JSON</span>
          </button>
        </div>
      </div>

      {/* Measured vs Simulated Potential Impact Panel */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-md border border-[#E6D4A6] bg-[#FDF9EE] p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#1B2326]">
              Measured Real-World Impact
            </h2>
            <span className="rounded border border-[#DDE4E5] bg-white px-2 py-0.5 text-[10px] font-semibold uppercase text-[#4B585C]">
              Measured
            </span>
          </div>
          <div className="mt-3 text-2xl font-semibold text-[#9A6700]">
            {impact.measured.status}
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[#6E4900]">
            {impact.measured.explanation}
          </p>
          {latestAudit && (
            <div className="mt-3 rounded-md border border-[#B6DFCD] bg-[#E8F5EE] p-2.5 text-[11px] text-[#175B3E]">
              Latest Operator Log: <strong>{latestAudit.chosenActionName}</strong>{' '}
              ({latestAudit.decisionStatus}) at{' '}
              <span className="tabular-nums font-mono">{formatISTClock(latestAudit.timestamp)}</span>
            </div>
          )}
        </div>

        <div className="cg-panel p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HeartHandshake
                className="h-4 w-4 text-[#1F5C66]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <h2 className="text-sm font-semibold text-[#1B2326]">
                Simulated Potential Impact (Model Estimate vs Baseline A)
              </h2>
            </div>
            <SourceBadge source="ESTIMATED" />
          </div>

          <div className="tabular-nums mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-md border border-[#DDE4E5] bg-[#F5F7F7] p-3">
              <div className="text-[11px] text-[#627075]">Loss Avoided (₹)</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#1F5C66]">
                ₹{impact.simulatedPotential.lossInrAvoided.toLocaleString('en-IN')}
              </div>
            </div>
            <div className="rounded-md border border-[#DDE4E5] bg-[#F5F7F7] p-3">
              <div className="text-[11px] text-[#627075]">Loss Avoided (kg)</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#1B2326]">
                {impact.simulatedPotential.lossKgAvoided} kg
              </div>
            </div>
            <div className="rounded-md border border-[#DDE4E5] bg-[#F5F7F7] p-3">
              <div className="text-[11px] text-[#627075]">Value Recovered</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#3E667D]">
                {impact.simulatedPotential.valueRecoveredInr >= 0 ? '+' : ''}₹
                {impact.simulatedPotential.valueRecoveredInr.toLocaleString(
                  'en-IN'
                )}
              </div>
            </div>
            <div className="rounded-md border border-[#DDE4E5] bg-[#F5F7F7] p-3">
              <div className="text-[11px] text-[#627075]">Energy / Proxy</div>
              <div className="mt-1 font-mono text-sm font-semibold text-[#1B2326]">
                {impact.simulatedPotential.energyKwh} kWh
              </div>
              <div className="text-[10px] text-[#627075]">
                {impact.simulatedPotential.emissionsProxyKgCo2e} kg CO2e proxy
              </div>
            </div>

            <div className="rounded-md border border-[#DDE4E5] bg-[#F5F7F7] p-3">
              <div className="text-[11px] text-[#627075]">Decision Lead Time</div>
              <div className="mt-1 font-mono text-base font-semibold text-[#9A6700]">
                {impact.simulatedPotential.decisionLeadTimeMinutes !== null
                  ? `${impact.simulatedPotential.decisionLeadTimeMinutes} min`
                  : 'N/A'}
              </div>
            </div>
            <div className="rounded-md border border-[#DDE4E5] bg-[#F5F7F7] p-3">
              <div className="text-[11px] text-[#627075]">Rescued Eligible</div>
              <div className="mt-1 font-mono text-base font-semibold text-[#1F5C66]">
                {impact.simulatedPotential.rescuedKg} kg
              </div>
            </div>
            <div className="rounded-md border border-[#DDE4E5] bg-[#F5F7F7] p-3">
              <div className="text-[11px] text-[#627075]">Partners Served</div>
              <div className="mt-1 font-mono text-base font-semibold text-[#1B2326]">
                {impact.simulatedPotential.partnersServed} /{' '}
                {allocation.eligiblePartnerCount}
              </div>
            </div>
            <div className="rounded-md border border-[#DDE4E5] bg-[#F5F7F7] p-3">
              <div className="text-[11px] text-[#627075]">
                Jain&apos;s Fairness Index
              </div>
              <div className="mt-1 font-mono text-base font-semibold text-[#3E667D]">
                {impact.simulatedPotential.jainsFairnessIndex.toFixed(3)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Rescue Controls & Safety Step */}
      <div className="cg-panel no-print p-4">
        <div className="grid grid-cols-1 gap-4 text-xs md:grid-cols-3">
          <div>
            <div className="mb-1 flex justify-between text-[#4B585C]">
              <label htmlFor="si-dist" className="font-medium">
                Max Rescue Distance Limit
              </label>
              <span className="tabular-nums font-mono font-semibold text-[#1B2326]">
                {maxDistanceKm} km
              </span>
            </div>
            <input
              id="si-dist"
              type="range"
              min={5}
              max={25}
              step={1}
              value={maxDistanceKm}
              onChange={(e) => setMaxDistanceKm(Number(e.target.value))}
              className="w-full accent-[#1F5C66]"
            />
          </div>

          <div>
            <div className="mb-1 flex justify-between text-[#4B585C]">
              <label htmlFor="si-frac" className="font-medium">
                Rescue Allocation Fraction
              </label>
              <span className="tabular-nums font-mono font-semibold text-[#1B2326]">
                {Math.round(scenarioParams.rescueFraction * 100)}% (
                {allocation.requestedKg} kg)
              </span>
            </div>
            <input
              id="si-frac"
              type="range"
              min={10}
              max={60}
              step={5}
              value={Math.round(scenarioParams.rescueFraction * 100)}
              onChange={(e) =>
                setScenarioParams({
                  rescueFraction: Number(e.target.value) / 100,
                })
              }
              className="w-full accent-[#1F5C66]"
            />
          </div>

          <div className="flex items-center">
            <label className="inline-flex cursor-pointer items-center gap-2.5 rounded-md border border-[#DDE4E5] bg-[#F5F7F7] px-3 py-2 text-xs text-[#1B2326]">
              <input
                type="checkbox"
                checked={scenarioParams.rescueSafetyInspected}
                onChange={(e) =>
                  setScenarioParams({ rescueSafetyInspected: e.target.checked })
                }
                className="h-4 w-4 accent-[#1F5C66]"
              />
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#1F7A54]" strokeWidth={1.75} />
              <span>
                Safety inspection by an authorised person completed
              </span>
            </label>
          </div>
        </div>

        <div
          className={`mt-3 flex items-center gap-2 rounded-md border px-3 py-2 text-xs ${
            allocation.eligible
              ? 'border-[#BBD3D7] bg-[#EDF5F6] text-[#153F46]'
              : 'border-[#E6D4A6] bg-[#FBF5E4] text-[#855800]'
          }`}
        >
          {allocation.eligible ? (
            <Scale className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#9A6700]" strokeWidth={1.75} />
          )}
          <span>{allocation.eligibilityReason}</span>
        </div>
      </div>

      {/* Map + Fair Allocation Table */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="cg-panel overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-[#DDE4E5] bg-[#F5F7F7]/70 px-4 py-2.5">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 shrink-0 text-[#1F5C66]" strokeWidth={1.75} aria-hidden="true" />
              <h2 className="tabular-nums text-sm font-semibold text-[#1B2326]">
                Nearby Partners ({maxDistanceKm} km)
              </h2>
            </div>
            <span className="shrink-0 whitespace-nowrap rounded border border-[#E6D4A6] bg-[#FBF5E4] px-1.5 py-0.5 text-[10px] font-semibold text-[#9A6700]">
              SAMPLE — unverified
            </span>
          </div>
          <div className="p-3">
            <RescueMap
              shipment={shipment}
              snapshot={snapshot}
              allocations={allocation.allocations}
              maxDistanceKm={maxDistanceKm}
            />
          </div>
        </div>

        <div className="cg-panel overflow-hidden xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDE4E5] bg-[#F5F7F7]/70 px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-[#1B2326]">
                Max-Min Fair Rescue Allocation
              </h2>
              <p className="tabular-nums text-[11px] text-[#627075]">
                Allocated: {allocation.totalAllocatedKg} kg • Unallocated:{' '}
                {allocation.unallocatedKg} kg • Jain&apos;s Index:{' '}
                {allocation.jainsFairnessIndex.toFixed(3)}
              </p>
            </div>
            <span className="rounded border border-[#E6D4A6] bg-[#FBF5E4] px-2 py-0.5 text-[10px] font-semibold text-[#9A6700]">
              SAMPLE — unverified directory
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px]">
              <thead className="border-b border-[#DDE4E5] bg-[#F5F7F7] text-[10px] font-semibold uppercase tracking-wider text-[#627075]">
                <tr>
                  <th className="px-1.5 py-2">Partner</th>
                  <th className="px-1.5 py-2">Verification</th>
                  <th className="px-1.5 py-2">Distance</th>
                  <th className="px-1.5 py-2">Window</th>
                  <th className="px-1.5 py-2">Accepts {commodity.name}?</th>
                  <th className="px-1.5 py-2">Capacity</th>
                  <th className="px-1.5 py-2 text-right">Allocated</th>
                </tr>
              </thead>
              <tbody className="tabular-nums divide-y divide-[#DDE4E5]">
                {allocation.allocations.map(({ partner, allocatedKg }) => {
                  const accepts = partner.acceptedCommodities.includes(
                    shipment.commodityId
                  );
                  const inRange = partner.distanceKm <= maxDistanceKm;
                  return (
                    <tr key={partner.id} className="transition-colors hover:bg-[#F5F7F7]">
                      <td className="px-1.5 py-2">
                        <div className="font-medium text-[#1B2326]">
                          {partner.name}
                        </div>
                        <div className="text-[10px] text-[#627075]">
                          {partner.type}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-1.5 py-2">
                        <span className="rounded border border-[#E6D4A6] bg-[#FBF5E4] px-1.5 py-0.5 text-[10px] font-semibold text-[#9A6700]">
                          {partner.verificationBadge}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-1.5 py-2 font-mono">
                        <span
                          className={
                            inRange ? 'text-[#1B2326]' : 'text-[#9F1D35]'
                          }
                        >
                          {partner.distanceKm} km
                        </span>
                      </td>
                      <td className="px-1.5 py-2 text-[#4B585C]">
                        {partner.pickupWindow}
                      </td>
                      <td className="px-1.5 py-2">
                        {accepts ? (
                          <span className="font-medium text-[#1F7A54]">Yes</span>
                        ) : (
                          <span className="text-[#627075]">No</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-1.5 py-2 font-mono text-[#4B585C]">
                        {partner.capacityKg} kg
                      </td>
                      <td className="whitespace-nowrap px-1.5 py-2 text-right font-mono font-semibold text-[#1F5C66]">
                        {allocatedKg} kg
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
