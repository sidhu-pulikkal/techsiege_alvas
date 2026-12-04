'use client';

import { useEffect } from 'react';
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

  useEffect(() => {
    if (!demoGuideOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDemoGuideOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [demoGuideOpen, setDemoGuideOpen]);

  if (!demoGuideOpen) return null;

  const handleGo = (step: DemoStep) => {
    if (step.selectHeroShipment) {
      setSelectedShipmentId('CG-2026-0001');
    }
    setActiveScreen(step.targetScreen);
  };

  return (
    <aside
      aria-label="Demo Guide"
      className="no-print fixed inset-y-0 right-0 z-40 flex w-full max-w-sm flex-col border-l border-white/[0.08] bg-[#0B1322] shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3.5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#28D7C0]">
            Operation Save the Shipment
          </p>
          <h2 className="text-sm font-semibold text-[#E6EEF8]">
            6-Step Demo Walkthrough
          </h2>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={resetDemoState}
            title="Reset demo state"
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2 py-1 text-[11px] text-[#8FA3BF] hover:text-[#E6EEF8]"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={() => setDemoGuideOpen(false)}
            aria-label="Close Demo Guide"
            className="rounded-lg p-1.5 text-[#8FA3BF] transition hover:bg-[#111C30] hover:text-[#E6EEF8]"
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
              className={`rounded-xl border p-3.5 transition ${
                isCurrent
                  ? 'border-[#28D7C0]/30 bg-[#111C30]'
                  : 'border-white/[0.06] bg-[#111C30]/60'
              }`}
            >
              <div className="flex items-start gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#4D9CFF]/20 text-[11px] font-bold text-[#4D9CFF]">
                  {step.number}
                </span>
                <h3 className="text-xs font-semibold text-[#E6EEF8]">
                  {step.title}
                </h3>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#8FA3BF]">
                {step.description}
              </p>
              <div className="mt-3 flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-[11px] text-[#8FA3BF]">
                  {isCurrent && (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#28D7C0]" />
                      <span className="text-[#28D7C0]">On this screen</span>
                    </>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => handleGo(step)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#28D7C0] px-2.5 py-1 text-xs font-semibold text-[#080D18] transition hover:bg-[#28D7C0]/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#28D7C0]"
                >
                  <span>Go</span>
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}

        <div className="rounded-xl border border-white/[0.06] bg-[#080D18] p-3 text-[11px] text-[#8FA3BF]">
          After approving in Step 6, open{' '}
          <button
            type="button"
            onClick={() => setActiveScreen('social-impact')}
            className="font-semibold text-[#28D7C0] underline hover:text-[#E6EEF8]"
          >
            Social Impact
          </button>{' '}
          to view rescue allocation &amp; export the report.
        </div>
      </div>
    </aside>
  );
}
