'use client';

import {
  BookOpen,
  GitBranch,
  HeartHandshake,
  LayoutDashboard,
  Scale,
  ShieldCheck,
  Thermometer,
} from 'lucide-react';
import { Logo } from '@/components/layout/Logo';
import { ScreenId } from '@/lib/types';
import { useChillGuardStore } from '@/store/useChillGuardStore';

interface NavItem {
  id: ScreenId;
  label: string;
  subtitle: string;
  Icon: typeof LayoutDashboard;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'command-centre',
    label: 'Command Centre',
    subtitle: 'Fleet overview',
    Icon: LayoutDashboard,
  },
  {
    id: 'shipment-twin',
    label: 'Shipment Twin',
    subtitle: 'Telemetry & forecast',
    Icon: Thermometer,
  },
  {
    id: 'future-engine',
    label: 'Future Engine',
    subtitle: 'Scenarios & Time Machine',
    Icon: GitBranch,
  },
  {
    id: 'decision-centre',
    label: 'Decision Centre',
    subtitle: 'Agents & ranking',
    Icon: Scale,
  },
  {
    id: 'social-impact',
    label: 'Social Impact',
    subtitle: 'Rescue & impact',
    Icon: HeartHandshake,
  },
  {
    id: 'data-audit',
    label: 'Data & Audit',
    subtitle: 'Sources & log',
    Icon: ShieldCheck,
  },
];

export function Sidebar() {
  const activeScreen = useChillGuardStore((s) => s.activeScreen);
  const setActiveScreen = useChillGuardStore((s) => s.setActiveScreen);
  const demoGuideOpen = useChillGuardStore((s) => s.demoGuideOpen);
  const setDemoGuideOpen = useChillGuardStore((s) => s.setDemoGuideOpen);

  return (
    <aside className="no-print flex w-full shrink-0 flex-col justify-between border-b border-[#DDE4E5] bg-white lg:w-60 lg:border-b-0 lg:border-r">
      <div className="p-3 lg:p-4">
        <div className="mb-2.5 flex items-center justify-between lg:mb-5 lg:block">
          <Logo />
          <button
            type="button"
            onClick={() => setDemoGuideOpen(!demoGuideOpen)}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#DDE4E5] bg-[#F5F7F7] px-3 text-xs font-medium text-[#1B2326] transition-colors hover:border-[#1F5C66] hover:text-[#1F5C66] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66] lg:hidden"
          >
            <BookOpen className="h-4 w-4 text-[#1F5C66]" strokeWidth={1.75} aria-hidden="true" />
            <span>Demo Guide</span>
          </button>
        </div>

        <nav
          aria-label="Primary navigation"
          className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:flex lg:flex-col"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeScreen === item.id;
            const Icon = item.Icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveScreen(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`group flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66] lg:gap-2.5 lg:px-3 lg:py-2 ${
                  isActive
                    ? 'border-[#B8D7DC] bg-[#EDF5F6] text-[#153F46]'
                    : 'border-transparent text-[#627075] hover:bg-[#F5F7F7] hover:text-[#1B2326]'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive
                      ? 'text-[#1F5C66]'
                      : 'text-[#627075] group-hover:text-[#1B2326]'
                  }`}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-semibold">
                    {item.label}
                  </div>
                  <div className="hidden truncate text-[11px] text-[#627075] lg:block">
                    {item.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="hidden border-t border-[#DDE4E5] p-4 lg:block">
        <button
          type="button"
          onClick={() => setDemoGuideOpen(!demoGuideOpen)}
          className={`flex h-9 w-full items-center justify-between rounded-md border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66] ${
            demoGuideOpen
              ? 'border-[#1F5C66] bg-[#EDF5F6] text-[#153F46]'
              : 'border-[#DDE4E5] bg-[#F5F7F7] text-[#1B2326] hover:border-[#1F5C66]'
          }`}
        >
          <span className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[#1F5C66]" strokeWidth={1.75} aria-hidden="true" />
            <span>Demo Guide (6 Steps)</span>
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#1F5C66]">
            {demoGuideOpen ? 'Hide' : 'Open'}
          </span>
        </button>
        <p className="mt-2.5 text-[11px] leading-relaxed text-[#627075]">
          Model: <span className="font-mono text-[#1B2326]">chillguard-ttq-1.0</span>
          <br />
          Decisions require human approval.
        </p>
      </div>
    </aside>
  );
}
