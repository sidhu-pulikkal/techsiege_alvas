'use client';

import { ArrowRight, CheckCircle2, X } from 'lucide-react';
import { ScreenId } from '@/lib/types';
import { useChillGuardStore } from '@/store/useChillGuardStore';

interface DemoStep {
  number: number;
  title: string;
  description: string;
  targetScreen: ScreenId;
  selectHeroShipment?: boolean;
  readyPhase: string;
}

const DEMO_STEPS: DemoStep[] = [
  {
    number: 1,
    title: 'Open Command Centre',
    description:
      'Review all active perishable shipments, their routes, initial quality, and data source badges.',
    targetScreen: 'command-centre',
    readyPhase: 'Phase 1 / 2',
  },
  {
    number: 2,
    title: 'Select Tomato Shipment (CG-2026-0001)',
    description:
      'Focus on the hero 2,000 kg Tomato load travelling from Kolar to Chennai Koyambedu Market.',
    targetScreen: 'shipment-twin',
    selectHeroShipment: true,
    readyPhase: 'Phase 2',
  },
  {
    number: 3,
    title: 'Trigger Refrigeration Failure + 120m Delay',
    description:
      'Inject a simulated cooling failure and traffic delay at the current sim time.',
    targetScreen: 'shipment-twin',
    selectHeroShipment: true,
    readyPhase: 'Phase 2',
  },
  {
    number: 4,
    title: 'Watch Risk Rise & Read Uncertainty',
    description:
      'Observe temperature climb toward ambient and check P10/P50/P90 shelf-life loss probability.',
    targetScreen: 'shipment-twin',
    selectHeroShipment: true,
    readyPhase: 'Phase 2',
  },
  {
    number: 5,
    title: 'Run the Food Future Engine',
    description:
      'Compare scenarios A–E side by side on quality, money, energy proxy, and Early Intervention Window.',
    targetScreen: 'future-engine',
    selectHeroShipment: true,
    readyPhase: 'Phase 3',
  },
  {
    number: 6,
    title: 'Review Agents, Approve & Check Impact',
    description:
      'Inspect 2-round agent negotiation, check hard constraints, approve with human checks, and view Social Impact.',
    targetScreen: 'decision-centre',
    selectHeroShipment: true,
    readyPhase: 'Phase 4 / 5',
  },
];

export function DemoGuideDrawer() {
  const demoGuideOpen = useChillGuardStore((s) => s.demoGuideOpen);
  const setDemoGuideOpen = useChillGuardStore((s) => s.setDemoGuideOpen);
  const setActiveScreen = useChillGuardStore((s) => s.setActiveScreen);
  const setSelectedShipmentId = useChillGuardStore((s) => s.setSelectedShipmentId);
  const activeScreen = useChillGuardStore((s) => s.activeScreen);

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
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-sm flex-col border-l border-white/[0.08] bg-[#0B1322] shadow-2xl"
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
        <button
          type="button"
          onClick={() => setDemoGuideOpen(false)}
          aria-label="Close Demo Guide"
          className="rounded-lg p-1.5 text-[#8FA3BF] transition hover:bg-[#111C30] hover:text-[#E6EEF8]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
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
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#4D9CFF]/20 text-[11px] font-bold text-[#4D9CFF]">
                    {step.number}
                  </span>
                  <h3 className="text-xs font-semibold text-[#E6EEF8]">
                    {step.title}
                  </h3>
                </div>
                <span className="rounded bg-white/[0.05] px-1.5 py-0.5 text-[10px] text-[#8FA3BF]">
                  {step.readyPhase}
                </span>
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
                  className="inline-flex items-center gap-1 rounded-lg bg-[#28D7C0] px-2.5 py-1 text-xs font-semibold text-[#080D18] transition hover:bg-[#28D7C0]/90"
                >
                  <span>Go</span>
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
