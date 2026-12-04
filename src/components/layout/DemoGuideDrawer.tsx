'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowRight, CheckCircle2, RotateCcw, X } from 'lucide-react';
import { ScreenId } from '@/lib/types';
import { useChillGuardStore } from '@/store/useChillGuardStore';

interface DemoStep {
  number: number;
  title: string;
  description: string;
  targetScreen: ScreenId;
  selectHeroShipment?: boolean;
}

const DEMO_STEPS: DemoStep[] = [
  {
    number: 1,
    title: 'Open Command Centre',
    description:
      'Review all active perishable shipments, live OSRM road corridors, alert feed, and data source badges.',
    targetScreen: 'command-centre',
  },
  {
    number: 2,
    title: 'Select Tomato Shipment (CG-2026-0001)',
    description:
      'Focus on the hero 2,000 kg Tomato shipment travelling from Kolar to Chennai Koyambedu Market.',
    targetScreen: 'shipment-twin',
    selectHeroShipment: true,
  },
  {
    number: 3,
    title: 'Trigger Refrigeration Failure + 120m Delay',
    description:
      'Click Trigger Refrigeration Failure and Trigger 120-min Delay on Shipment Twin, then Play or Step +30 Sim Min.',
    targetScreen: 'shipment-twin',
    selectHeroShipment: true,
  },
  {
    number: 4,
    title: 'Watch Risk Rise & Read Forecast Uncertainty',
    description:
      'Watch cargo temperature climb toward ambient, remaining shelf life plunge, risk shift Good → Watch, and P10–P90 band update.',
    targetScreen: 'shipment-twin',
    selectHeroShipment: true,
  },
  {
    number: 5,
    title: 'Run the Food Future Engine',
    description:
      'Compare Scenarios A–E side by side, check Early Intervention Window, and explore Time Machine counterfactuals.',
    targetScreen: 'future-engine',
    selectHeroShipment: true,
  },
  {
    number: 6,
    title: 'Review Agents, Approve & Check Impact',
    description:
      'Inspect 2-round agent negotiation and live weights in Decision Centre, Approve #1 with human checks, then open Social Impact.',
    targetScreen: 'decision-centre',
    selectHeroShipment: true,
  },
];

export function DemoGuideDrawer() {
  const demoGuideOpen = useChillGuardStore((s) => s.demoGuideOpen);
  const setDemoGuideOpen = useChillGuardStore((s) => s.setDemoGuideOpen);
  const setActiveScreen = useChillGuardStore((s) => s.setActiveScreen);
  const setSelectedShipmentId = useChillGuardStore((s) => s.setSelectedShipmentId);
  const resetDemoState = useChillGuardStore((s) => s.resetDemoState);
  const activeScreen = useChillGuardStore((s) => s.activeScreen);

  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!demoGuideOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDemoGuideOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [demoGuideOpen, setDemoGuideOpen]);

  if (!demoGuideOpen) return null;

  const navigateScreen = (screen: ScreenId) => {
    const targetPath = `/${screen}`;
    if (pathname === '/') {
      setActiveScreen(screen);
    } else if (pathname !== targetPath) {
      router.push(targetPath);
    }
  };

  const handleGo = (step: DemoStep) => {
    if (step.selectHeroShipment) {
      setSelectedShipmentId('CG-2026-0001');
    }
    navigateScreen(step.targetScreen);
  };

  return (
    <aside
      aria-label="Demo Guide"
      className="no-print cg-theme-transition fixed inset-y-0 right-0 z-40 flex w-full max-w-sm flex-col border-l border-[var(--cg-border)] bg-[var(--cg-bg-alt)] shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-[var(--cg-border)] px-4 py-3.5">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--cg-accent-text)]">
            Operation Save the Shipment
          </p>
          <h2 className="font-display text-sm font-bold text-[var(--cg-text)]">
            6-Step Demo Walkthrough
          </h2>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={resetDemoState}
            title="Reset demo state"
            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--cg-muted)] hover:text-[var(--cg-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-secondary)]"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={() => setDemoGuideOpen(false)}
            aria-label="Close Demo Guide"
            className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-[var(--cg-muted)] transition hover:bg-[var(--cg-surface)] hover:text-[var(--cg-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-secondary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {DEMO_STEPS.map((step) => {
          const isCurrent = activeScreen === step.targetScreen;
          return (
            <div
              key={step.number}
              className={`rounded-2xl border p-3.5 transition ${
                isCurrent
                  ? 'border-[var(--cg-status-good-border)] bg-[var(--cg-surface)] shadow-sm'
                  : 'border-[var(--cg-border)] bg-[var(--cg-surface)]'
              }`}
            >
              <div className="flex items-start gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--cg-secondary-tint)] text-[11px] font-bold text-[var(--cg-secondary-text)]">
                  {step.number}
                </span>
                <h3 className="text-xs font-semibold text-[var(--cg-text)]">
                  {step.title}
                </h3>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[var(--cg-muted)]">
                {step.description}
              </p>
              <div className="mt-3 flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-[11px] text-[var(--cg-muted)]">
                  {isCurrent && (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-[var(--cg-accent-text)]" />
                      <span className="font-medium text-[var(--cg-accent-text)]">
                        On this screen
                      </span>
                    </>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => handleGo(step)}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-[var(--cg-accent)] px-3 py-1 text-xs font-semibold text-[#080D18] transition hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-secondary)]"
                >
                  <span>Go</span>
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}

        <div className="rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface-2)] p-3 text-[11px] text-[var(--cg-muted)]">
          After approving in Step 6, open{' '}
          <button
            type="button"
            onClick={() => navigateScreen('social-impact')}
            className="font-semibold text-[var(--cg-accent-text)] underline hover:text-[var(--cg-text)]"
          >
            Social Impact
          </button>{' '}
          to view rescue allocation &amp; export the report.
        </div>
      </div>
    </aside>
  );
}
