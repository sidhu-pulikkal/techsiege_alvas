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
import { usePathname, useRouter } from 'next/navigation';
import { Logo } from '@/components/layout/Logo';
import { ScreenId } from '@/lib/types';
import { useChillGuardStore } from '@/store/useChillGuardStore';

interface NavItem {
  id: ScreenId;
  href: string;
  label: string;
  phaseNote: string;
  Icon: typeof LayoutDashboard;
}

export const APP_NAV_ITEMS: NavItem[] = [
  {
    id: 'command-centre',
    href: '/command-centre',
    label: 'Command Centre',
    phaseNote: 'Fleet overview',
    Icon: LayoutDashboard,
  },
  {
    id: 'shipment-twin',
    href: '/shipment-twin',
    label: 'Shipment Twin',
    phaseNote: 'Telemetry & forecast',
    Icon: ThermometerSnowflake,
  },
  {
    id: 'future-engine',
    href: '/future-engine',
    label: 'Future Engine',
    phaseNote: 'Scenarios & Time Machine',
    Icon: GitBranch,
  },
  {
    id: 'decision-centre',
    href: '/decision-centre',
    label: 'Decision Centre',
    phaseNote: 'Agents & ranking',
    Icon: Scale,
  },
  {
    id: 'social-impact',
    href: '/social-impact',
    label: 'Social Impact',
    phaseNote: 'Rescue & impact',
    Icon: HeartHandshake,
  },
  {
    id: 'data-audit',
    href: '/data-audit',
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

  const pathname = usePathname();
  const router = useRouter();

  const handleSelect = (item: NavItem) => {
    if (pathname === '/') {
      setActiveScreen(item.id);
    } else if (pathname !== item.href) {
      router.push(item.href);
    }
  };

  return (
    <aside className="no-print cg-theme-transition flex w-full shrink-0 flex-col justify-between border-b border-[var(--cg-border)] bg-[var(--cg-bg-alt)] lg:w-60 lg:border-b-0 lg:border-r">
      <div className="p-4">
        <div className="mb-5 flex items-center justify-between lg:block">
          <Logo />
          <button
            type="button"
            onClick={() => setDemoGuideOpen(!demoGuideOpen)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] px-3 py-2 text-xs font-semibold text-[var(--cg-secondary-text)] shadow-sm transition hover:border-[var(--cg-secondary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-secondary)] lg:hidden"
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Demo Guide</span>
          </button>
        </div>

        <nav
          aria-label="Primary application navigation"
          className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:flex lg:flex-col"
        >
          {APP_NAV_ITEMS.map((item) => {
            const isActive = activeScreen === item.id;
            const Icon = item.Icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item)}
                aria-current={isActive ? 'page' : undefined}
                className={`group flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-secondary)] ${
                  isActive
                    ? 'border border-[var(--cg-status-good-border)] bg-[var(--cg-surface)] text-[var(--cg-text)] shadow-sm'
                    : 'border border-transparent text-[var(--cg-muted)] hover:bg-[var(--cg-surface)] hover:text-[var(--cg-text)]'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive
                      ? 'text-[var(--cg-accent-text)]'
                      : 'text-[var(--cg-muted)] group-hover:text-[var(--cg-text)]'
                  }`}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">
                    {item.label}
                  </div>
                  <div className="hidden truncate text-[11px] text-[var(--cg-muted)] lg:block">
                    {item.phaseNote}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="hidden border-t border-[var(--cg-border)] p-4 lg:block">
        <button
          type="button"
          onClick={() => setDemoGuideOpen(!demoGuideOpen)}
          className={`flex min-h-[44px] w-full items-center justify-between rounded-xl border px-3 py-2.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-secondary)] ${
            demoGuideOpen
              ? 'border-[var(--cg-secondary)] bg-[var(--cg-secondary-tint)] text-[var(--cg-text)]'
              : 'border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-text)] hover:border-[var(--cg-secondary)]'
          }`}
        >
          <span className="flex items-center gap-2">
            <BookOpen
              className="h-4 w-4 text-[var(--cg-secondary-text)]"
              aria-hidden="true"
            />
            <span>Demo Guide (6 Steps)</span>
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--cg-secondary-text)]">
            {demoGuideOpen ? 'Hide' : 'Open'}
          </span>
        </button>
        <p className="mt-2.5 text-[11px] leading-relaxed text-[var(--cg-muted)]">
          Model:{' '}
          <span className="font-mono font-medium text-[var(--cg-text)]">
            chillguard-ttq-1.0
          </span>
          <br />
          Decisions require human approval.
        </p>
      </div>
    </aside>
  );
}
