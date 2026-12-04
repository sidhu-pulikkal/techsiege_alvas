'use client';

import { useEffect } from 'react';
import { Clock, Pause, Play, RotateCcw } from 'lucide-react';
import { COMMODITIES } from '@/config/commodities';
import { SourceBadge } from '@/components/common/SourceBadge';
import { ThemeToggle } from '@/components/theme/ThemeToggle';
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
    <header className="no-print cg-theme-transition flex flex-wrap items-center justify-between gap-3 border-b border-[var(--cg-border)] bg-[var(--cg-bg-alt)] px-4 py-3">
      {/* Left: Sim Clock + Controls */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] px-3 py-1.5 shadow-sm">
          <Clock
            className="h-4 w-4 text-[var(--cg-accent-text)]"
            aria-hidden="true"
          />
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--cg-muted)]">
              Sim Clock (IST)
            </div>
            <div className="font-mono text-xs font-semibold text-[var(--cg-text)]">
              {formatISTClock(simTime)}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={togglePlaying}
          aria-label={isPlaying ? 'Pause simulation clock' : 'Play simulation clock'}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-secondary)]"
          style={
            isPlaying
              ? {
                  borderColor: 'var(--cg-status-watch-border)',
                  backgroundColor: 'var(--cg-status-watch-bg)',
                  color: 'var(--cg-status-watch-text)',
                }
              : {
                  borderColor: 'var(--cg-status-good-border)',
                  backgroundColor: 'var(--cg-status-good-bg)',
                  color: 'var(--cg-status-good-text)',
                }
          }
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
          className="inline-flex min-h-[44px] items-center rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] p-1 shadow-sm"
          role="group"
          aria-label="Simulation speed"
        >
          {SPEEDS.map((spd) => (
            <button
              key={spd}
              type="button"
              onClick={() => setSimSpeed(spd)}
              className={`min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-secondary)] ${
                simSpeed === spd
                  ? 'bg-[var(--cg-secondary)] text-[#080D18]'
                  : 'text-[var(--cg-muted)] hover:text-[var(--cg-text)]'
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
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] px-3 py-2 text-xs font-medium text-[var(--cg-muted)] shadow-sm transition hover:border-[var(--cg-text)] hover:text-[var(--cg-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-secondary)]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Reset</span>
        </button>
      </div>

      {/* Middle: Active Shipment Selector */}
      <div className="flex min-w-0 max-w-full items-center gap-2">
        <label
          htmlFor="active-shipment-select"
          className="shrink-0 text-xs font-semibold text-[var(--cg-muted)]"
        >
          Shipment:
        </label>
        <select
          id="active-shipment-select"
          value={selectedShipmentId}
          onChange={(e) => setSelectedShipmentId(e.target.value)}
          className="min-h-[44px] min-w-0 max-w-full truncate rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--cg-text)] shadow-sm focus:border-[var(--cg-secondary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-secondary)] sm:max-w-sm"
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

      {/* Right: Data Source Status Chips + Theme Toggle */}
      <div className="flex flex-wrap items-center gap-2">
        {chipList.map((chip) => (
          <div
            key={chip.key}
            title={`${chip.provider} — ${chip.note}`}
            className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] px-2.5 py-1 text-[11px] shadow-sm"
          >
            <span className="font-semibold text-[var(--cg-text)]">
              {chip.label}:
            </span>
            <SourceBadge source={chip.source} detail={chip.provider} />
            <span className="hidden font-mono text-[10px] text-[var(--cg-muted)] xl:inline">
              {formatISTTimeOnly(chip.fetchedAt)}
            </span>
          </div>
        ))}
        <ThemeToggle />
      </div>
    </header>
  );
}
