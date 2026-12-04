'use client';

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  DEMO_INITIAL_SIM_TIME_ISO,
  DEMO_SHIPMENTS,
} from '@/config/demoShipments';
import { addMinutesISO } from '@/lib/time';
import {
  FaultLevel,
  ScreenId,
  Shipment,
  SimSpeed,
  SourceStatusChip,
} from '@/lib/types';

interface ChillGuardState {
  activeScreen: ScreenId;
  selectedShipmentId: string;
  shipments: Shipment[];
  simTime: string;
  isPlaying: boolean;
  simSpeed: SimSpeed;
  faultLevel: FaultLevel;
  demoGuideOpen: boolean;
  sourceStatuses: Record<'weather' | 'prices' | 'routing' | 'gps', SourceStatusChip>;

  setActiveScreen: (screen: ScreenId) => void;
  setSelectedShipmentId: (id: string) => void;
  togglePlaying: () => void;
  setPlaying: (playing: boolean) => void;
  setSimSpeed: (speed: SimSpeed) => void;
  tickSimClock: (realElapsedSeconds?: number) => void;
  setSimTime: (iso: string) => void;
  setFaultLevel: (level: FaultLevel) => void;
  setDemoGuideOpen: (open: boolean) => void;
  resetDemoState: () => void;
}

const INITIAL_SOURCE_STATUSES: Record<
  'weather' | 'prices' | 'routing' | 'gps',
  SourceStatusChip
> = {
  weather: {
    key: 'weather',
    label: 'Weather',
    source: 'FALLBACK',
    provider: 'Daily 30°C ±5°C curve (Phase 2 connects OpenWeatherMap)',
    fetchedAt: DEMO_INITIAL_SIM_TIME_ISO,
    note: 'Live API route scheduled in Phase 2.',
  },
  prices: {
    key: 'prices',
    label: 'Prices',
    source: 'FALLBACK',
    provider: 'Editable ASSUMED mandi defaults (Phase 2 connects Agmarknet)',
    fetchedAt: DEMO_INITIAL_SIM_TIME_ISO,
    note: 'Live API route scheduled in Phase 2.',
  },
  routing: {
    key: 'routing',
    label: 'Routing',
    source: 'FALLBACK',
    provider: 'Straight-line × 1.3 road factor (Phase 2 connects OSRM)',
    fetchedAt: DEMO_INITIAL_SIM_TIME_ISO,
    note: 'Live OSRM route proxy scheduled in Phase 2.',
  },
  gps: {
    key: 'gps',
    label: 'GPS',
    source: 'SIMULATED',
    provider: 'ChillGuard Virtual IoT Engine',
    fetchedAt: DEMO_INITIAL_SIM_TIME_ISO,
    note: 'Simulated coordinates only (no physical GPS tracker).',
  },
};

export const useChillGuardStore = create<ChillGuardState>()(
  persist(
    (set) => ({
      activeScreen: 'command-centre',
      selectedShipmentId: DEMO_SHIPMENTS[0].id,
      shipments: DEMO_SHIPMENTS,
      simTime: DEMO_INITIAL_SIM_TIME_ISO,
      isPlaying: false,
      simSpeed: 300,
      faultLevel: 'Off',
      demoGuideOpen: false,
      sourceStatuses: INITIAL_SOURCE_STATUSES,

      setActiveScreen: (screen) => set({ activeScreen: screen }),
      setSelectedShipmentId: (id) => set({ selectedShipmentId: id }),
      togglePlaying: () => set((s) => ({ isPlaying: !s.isPlaying })),
      setPlaying: (playing) => set({ isPlaying: playing }),
      setSimSpeed: (speed) => set({ simSpeed: speed }),
      tickSimClock: (realElapsedSeconds = 1) =>
        set((s) => {
          // At 300x speed, 1 real second advances 5 simulated minutes (300 sim seconds).
          const simMinutesDelta = (realElapsedSeconds * s.simSpeed) / 60;
          return {
            simTime: addMinutesISO(s.simTime, simMinutesDelta),
          };
        }),
      setSimTime: (iso) => set({ simTime: iso }),
      setFaultLevel: (level) => set({ faultLevel: level }),
      setDemoGuideOpen: (open) => set({ demoGuideOpen: open }),
      resetDemoState: () =>
        set({
          selectedShipmentId: DEMO_SHIPMENTS[0].id,
          shipments: DEMO_SHIPMENTS,
          simTime: DEMO_INITIAL_SIM_TIME_ISO,
          isPlaying: false,
          simSpeed: 300,
          faultLevel: 'Off',
          sourceStatuses: INITIAL_SOURCE_STATUSES,
        }),
    }),
    {
      name: 'chillguard-state-v1',
      storage: createJSONStorage(() =>
        typeof window !== 'undefined'
          ? window.localStorage
          : {
              getItem: () => null,
              setItem: () => {},
              removeItem: () => {},
            }
      ),
      skipHydration: true,
      partialize: (state) => ({
        activeScreen: state.activeScreen,
        selectedShipmentId: state.selectedShipmentId,
        simTime: state.simTime,
        simSpeed: state.simSpeed,
        faultLevel: state.faultLevel,
      }),
    }
  )
);
