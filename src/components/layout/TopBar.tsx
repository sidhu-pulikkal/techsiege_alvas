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
    <header className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] bg-[#0B1322]/90 px-4 py-3 backdrop-blur">
      {/* Left: Sim Clock + Controls */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#111C30] px-3 py-1.5">
          <Clock className="h-4 w-4 text-[#28D7C0]" aria-hidden="true" />
          <div>
            <div className="text-[10px] uppercase tracking-wider text-[#8FA3BF]">
              Sim Clock (IST)
            </div>
            <div className="font-mono text-xs font-medium text-[#E6EEF8]">
              {formatISTClock(simTime)}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={togglePlaying}
          aria-label={isPlaying ? 'Pause simulation clock' : 'Play simulation clock'}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#28D7C0] ${
            isPlaying
              ? 'border-[#F5B942]/40 bg-[#F5B942]/15 text-[#F5B942] hover:bg-[#F5B942]/25'
              : 'border-[#28D7C0]/40 bg-[#28D7C0]/15 text-[#28D7C0] hover:bg-[#28D7C0]/25'
          }`}
        >
          {isPlaying ? (
            <>
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Pause</span>
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Play</span>
            </>
          )}
        </button>

        <div
          className="inline-flex items-center rounded-lg border border-white/[0.08] bg-[#111C30] p-0.5"
          role="group"
          aria-label="Simulation speed"
        >
          {SPEEDS.map((spd) => (
            <button
              key={spd}
              type="button"
              onClick={() => setSimSpeed(spd)}
              className={`rounded-md px-2 py-1 text-xs font-medium transition ${
                simSpeed === spd
                  ? 'bg-[#4D9CFF] text-[#080D18] font-semibold'
                  : 'text-[#8FA3BF] hover:text-[#E6EEF8]'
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
          className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#111C30] px-2.5 py-2 text-xs text-[#8FA3BF] transition hover:border-white/20 hover:text-[#E6EEF8]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Reset</span>
        </button>
      </div>

      {/* Middle: Active Shipment Selector */}
      <div className="flex min-w-0 max-w-full items-center gap-2">
        <label
          htmlFor="active-shipment-select"
          className="shrink-0 text-xs font-medium text-[#8FA3BF]"
        >
          Shipment:
        </label>
        <select
          id="active-shipment-select"
          value={selectedShipmentId}
          onChange={(e) => setSelectedShipmentId(e.target.value)}
          className="min-w-0 max-w-full truncate rounded-lg border border-white/[0.1] bg-[#111C30] px-3 py-1.5 text-xs font-medium text-[#E6EEF8] focus:border-[#28D7C0] focus:outline-none sm:max-w-sm"
        >
          {shipments.map((sh) => {
            const commodityName = COMMODITIES[sh.commodityId]?.name ?? sh.commodityId;
            return (
              <option key={sh.id} value={sh.id}>
                {sh.id} — {commodityName} ({sh.origin.name} → {sh.destination.name})
              </option>
            );
          })}
        </select>
      </div>

      {/* Right: Data Source Status Chips */}
      <div className="flex flex-wrap items-center gap-2">
        {chipList.map((chip) => (
          <div
            key={chip.key}
            title={`${chip.provider} — ${chip.note}`}
            className="flex items-center gap-1.5 rounded-lg border border-white/[0.06] bg-[#111C30] px-2.5 py-1 text-[11px]"
          >
            <span className="font-medium text-[#E6EEF8]">{chip.label}:</span>
            <SourceBadge source={chip.source} detail={chip.provider} />
            <span className="hidden text-[10px] text-[#8FA3BF] xl:inline">
              {formatISTTimeOnly(chip.fetchedAt)}
            </span>
          </div>
        ))}
      </div>
    </header>
  );
}
