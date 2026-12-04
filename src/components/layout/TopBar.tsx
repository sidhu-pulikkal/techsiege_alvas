'use client';

import { useEffect } from 'react';
import { Clock, Pause, Play, RotateCcw } from 'lucide-react';
import { COMMODITIES } from '@/config/commodities';
import { SourceBadge } from '@/components/common/SourceBadge';
import { formatISTClock, formatISTTimeOnly } from '@/lib/time';
import { SimSpeed } from '@/lib/types';
import { useChillGuardStore } from '@/store/useChillGuardStore';

const SPEEDS: SimSpeed[] = [1, 60, 300, 600];

export function TopBar() {
  const simTime = useChillGuardStore((s) => s.simTime);
  const isPlaying = useChillGuardStore((s) => s.isPlaying);
  const simSpeed = useChillGuardStore((s) => s.simSpeed);
  const shipments = useChillGuardStore((s) => s.shipments);
  const selectedShipmentId = useChillGuardStore((s) => s.selectedShipmentId);
  const sourceStatuses = useChillGuardStore((s) => s.sourceStatuses);

  const togglePlaying = useChillGuardStore((s) => s.togglePlaying);
  const setSimSpeed = useChillGuardStore((s) => s.setSimSpeed);
  const tickSimClock = useChillGuardStore((s) => s.tickSimClock);
  const setSelectedShipmentId = useChillGuardStore((s) => s.setSelectedShipmentId);
  const resetDemoState = useChillGuardStore((s) => s.resetDemoState);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      tickSimClock(1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isPlaying, tickSimClock]);

  const chipList = [
    sourceStatuses.weather,
    sourceStatuses.prices,
    sourceStatuses.routing,
    sourceStatuses.gps,
  ];

  return (
    <header className="no-print flex flex-wrap items-center justify-between gap-2.5 border-b border-[#DDE4E5] bg-white px-3 py-2 sm:px-6 sm:py-2.5">
      {/* Left: Sim Clock + Controls */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex h-9 items-center gap-2 rounded-md border border-[#DDE4E5] bg-[#F5F7F7] px-2.5">
          <Clock className="h-4 w-4 text-[#1F5C66]" strokeWidth={1.75} aria-hidden="true" />
          <div className="flex items-baseline gap-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#627075]">
              Sim Clock
            </span>
            <span className="font-mono text-xs font-semibold tabular-nums text-[#1B2326]">
              {formatISTClock(simTime)}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={togglePlaying}
          aria-label={isPlaying ? 'Pause simulation clock' : 'Play simulation clock'}
          className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66] ${
            isPlaying
              ? 'border-[#E6CFA0] bg-[#FBF5E4] text-[#7A5200] hover:bg-[#F7ECCE]'
              : 'border-[#1F5C66] bg-[#1F5C66] text-white hover:bg-[#153F46]'
          }`}
        >
          {isPlaying ? (
            <>
              <Pause className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Pause</span>
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Play</span>
            </>
          )}
        </button>

        <div
          className="inline-flex h-9 items-center rounded-md border border-[#DDE4E5] bg-[#F5F7F7] p-0.5"
          role="group"
          aria-label="Simulation speed"
        >
          {SPEEDS.map((spd) => (
            <button
              key={spd}
              type="button"
              onClick={() => setSimSpeed(spd)}
              className={`h-7 rounded px-2 text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66] ${
                simSpeed === spd
                  ? 'bg-white font-semibold text-[#153F46] shadow-xs'
                  : 'text-[#627075] hover:text-[#1B2326]'
              }`}
            >
              {spd}×
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={resetDemoState}
          title="Reset simulation clock and demo state"
          aria-label="Reset simulation clock and demo state"
          className="inline-flex h-9 items-center gap-1 rounded-md border border-[#DDE4E5] bg-white px-2.5 text-xs font-medium text-[#627075] transition-colors hover:border-[#B8C4C6] hover:text-[#1B2326] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66]"
        >
          <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span className="hidden sm:inline">Reset</span>
        </button>
      </div>

      {/* Middle: Active Shipment Selector */}
      <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto sm:max-w-[320px] xl:max-w-[350px]">
        <label
          htmlFor="active-shipment-select"
          className="shrink-0 text-xs font-medium text-[#627075]"
        >
          Shipment
        </label>
        <select
          id="active-shipment-select"
          value={selectedShipmentId}
          onChange={(e) => setSelectedShipmentId(e.target.value)}
          className="h-9 w-full min-w-0 flex-1 rounded-md border border-[#DDE4E5] bg-white px-2.5 text-xs font-medium text-[#1B2326] focus:border-[#1F5C66] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66]"
        >
          {shipments.map((sh) => {
            const commodityName = COMMODITIES[sh.commodityId]?.name ?? sh.commodityId;
            return (
              <option key={sh.id} value={sh.id}>
                {sh.id} - {commodityName} ({sh.origin.name} to {sh.destination.name})
              </option>
            );
          })}
        </select>
      </div>

      {/* Right: Data Source Status Chips */}
      <div className="flex flex-wrap items-center gap-1.5">
        {chipList.map((chip) => (
          <div
            key={chip.key}
            title={`${chip.provider}: ${chip.note}`}
            className="flex h-8 items-center gap-1.5 rounded-md border border-[#DDE4E5] bg-[#F5F7F7] px-2 text-[11px]"
          >
            <span className="font-medium text-[#1B2326]">{chip.label}:</span>
            <SourceBadge source={chip.source} detail={chip.provider} />
            <span className="hidden font-mono text-[10px] tabular-nums text-[#627075] xl:inline">
              {formatISTTimeOnly(chip.fetchedAt)}
            </span>
          </div>
        ))}
      </div>
    </header>
  );
}
