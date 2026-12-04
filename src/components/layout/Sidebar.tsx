'use client';

import {
  BookOpen,
  GitBranch,
  HeartHandshake,
  LayoutDashboard,
  Scale,
  ShieldCheck,
  ThermometerSnowflake,
} from 'lucide-react';
import { Logo } from '@/components/layout/Logo';
import { ScreenId } from '@/lib/types';
import { useChillGuardStore } from '@/store/useChillGuardStore';

interface NavItem {
  id: ScreenId;
  label: string;
  phaseNote: string;
  Icon: typeof LayoutDashboard;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'command-centre',
    label: 'Command Centre',
    phaseNote: 'Fleet overview',
    Icon: LayoutDashboard,
  },
  {
    id: 'shipment-twin',
    label: 'Shipment Twin',
    phaseNote: 'Telemetry & forecast',
    Icon: ThermometerSnowflake,
  },
  {
    id: 'future-engine',
    label: 'Future Engine',
    phaseNote: 'Scenarios & Time Machine',
    Icon: GitBranch,
  },
  {
    id: 'decision-centre',
    label: 'Decision Centre',
    phaseNote: 'Agents & ranking',
    Icon: Scale,
  },
  {
    id: 'social-impact',
    label: 'Social Impact',
    phaseNote: 'Rescue & impact',
    Icon: HeartHandshake,
  },
  {
    id: 'data-audit',
    label: 'Data & Audit',
    phaseNote: 'Sources & log',
    Icon: ShieldCheck,
  },
];

export function Sidebar() {
  const activeScreen = useChillGuardStore((s) => s.activeScreen);
  const setActiveScreen = useChillGuardStore((s) => s.setActiveScreen);
  const demoGuideOpen = useChillGuardStore((s) => s.demoGuideOpen);
  const setDemoGuideOpen = useChillGuardStore((s) => s.setDemoGuideOpen);

  return (
    <aside className="no-print flex w-full shrink-0 flex-col justify-between border-b border-white/[0.06] bg-[#0B1322] lg:w-56 lg:border-b-0 lg:border-r">
      <div className="p-4">
        <div className="mb-5 flex items-center justify-between lg:block">
          <Logo />
          <button
            type="button"
            onClick={() => setDemoGuideOpen(!demoGuideOpen)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#4D9CFF]/30 bg-[#4D9CFF]/10 px-2.5 py-1.5 text-xs font-medium text-[#4D9CFF] transition hover:bg-[#4D9CFF]/20 lg:hidden"
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Demo Guide</span>
          </button>
        </div>

        <nav aria-label="Primary navigation" className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:flex lg:flex-col">
          {NAV_ITEMS.map((item) => {
            const isActive = activeScreen === item.id;
            const Icon = item.Icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveScreen(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#28D7C0] ${
                  isActive
                    ? 'border border-[#28D7C0]/30 bg-[#111C30] text-[#E6EEF8] shadow-[0_0_24px_rgba(40,215,192,0.08)]'
                    : 'border border-transparent text-[#8FA3BF] hover:bg-[#111C30]/60 hover:text-[#E6EEF8]'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive
                      ? 'text-[#28D7C0]'
                      : 'text-[#8FA3BF] group-hover:text-[#E6EEF8]'
                  }`}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{item.label}</div>
                  <div className="hidden truncate text-[11px] text-[#8FA3BF] lg:block">
                    {item.phaseNote}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="hidden border-t border-white/[0.06] p-4 lg:block">
        <button
          type="button"
          onClick={() => setDemoGuideOpen(!demoGuideOpen)}
          className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-xs font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4D9CFF] ${
            demoGuideOpen
              ? 'border-[#4D9CFF]/50 bg-[#4D9CFF]/15 text-[#E6EEF8]'
              : 'border-white/[0.08] bg-[#111C30] text-[#E6EEF8] hover:border-[#4D9CFF]/40'
          }`}
        >
          <span className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[#4D9CFF]" aria-hidden="true" />
            <span>Demo Guide (6 Steps)</span>
          </span>
          <span className="text-[10px] uppercase tracking-wider text-[#4D9CFF]">
            {demoGuideOpen ? 'Hide' : 'Open'}
          </span>
        </button>
        <p className="mt-2.5 text-[11px] leading-relaxed text-[#8FA3BF]">
          Model: <span className="font-mono text-[#E6EEF8]">chillguard-ttq-1.0</span>
          <br />
          Decisions require human approval.
        </p>
      </div>
    </aside>
  );
}
