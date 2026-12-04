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
      'Watch cargo temperature climb toward ambient, remaining shelf life drop, risk shift Good to Watch, and P10-P90 band update.',
    targetScreen: 'shipment-twin',
    selectHeroShipment: true,
  },
  {
    number: 5,
    title: 'Run the Food Future Engine',
    description:
      'Compare Scenarios A to E side by side, check Early Intervention Window, and explore Time Machine counterfactuals.',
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
      className="no-print fixed inset-y-0 right-0 z-[1050] flex w-full max-w-sm flex-col border-l border-[#DDE4E5] bg-white shadow-xl"
    >
      <div className="flex items-center justify-between border-b border-[#DDE4E5] bg-[#F5F7F7] px-4 py-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1F5C66]">
            Operation Save the Shipment
          </p>
          <h2 className="text-sm font-semibold text-[#1B2326]">
            6-Step Demo Walkthrough
          </h2>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={resetDemoState}
            title="Reset demo state"
            className="inline-flex h-8 items-center gap-1 rounded border border-[#DDE4E5] bg-white px-2.5 text-[11px] font-medium text-[#627075] hover:text-[#1B2326] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66]"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={() => setDemoGuideOpen(false)}
            aria-label="Close Demo Guide"
            className="inline-flex h-8 w-8 items-center justify-center rounded border border-transparent text-[#627075] transition-colors hover:bg-white hover:text-[#1B2326] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
        {DEMO_STEPS.map((step) => {
          const isCurrent = activeScreen === step.targetScreen;
          return (
            <div
              key={step.number}
              className={`rounded-md border p-3 ${
                isCurrent
                  ? 'border-[#B8D7DC] bg-[#F4F9F9]'
                  : 'border-[#DDE4E5] bg-white'
              }`}
            >
              <div className="flex items-start gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-[#EEF4F7] text-[11px] font-semibold tabular-nums text-[#1F5C66]">
                  {step.number}
                </span>
                <h3 className="text-xs font-semibold text-[#1B2326]">
                  {step.title}
                </h3>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#627075]">
                {step.description}
              </p>
              <div className="mt-2.5 flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-[11px] text-[#627075]">
                  {isCurrent && (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#1F5C66]" strokeWidth={1.75} />
                      <span className="font-medium text-[#1F5C66]">
                        On this screen
                      </span>
                    </>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => handleGo(step)}
                  className="inline-flex h-8 items-center gap-1 rounded bg-[#1F5C66] px-2.5 text-xs font-medium text-white transition-colors hover:bg-[#153F46] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66]"
                >
                  <span>Go</span>
                  <ArrowRight className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}

        <div className="rounded-md border border-[#DDE4E5] bg-[#F5F7F7] p-3 text-[11px] text-[#627075]">
          After approving in Step 6, open{' '}
          <button
            type="button"
            onClick={() => setActiveScreen('social-impact')}
            className="font-semibold text-[#1F5C66] underline hover:text-[#153F46]"
          >
            Social Impact
          </button>{' '}
          to view rescue allocation and export the report.
        </div>
      </div>
    </aside>
  );
}
