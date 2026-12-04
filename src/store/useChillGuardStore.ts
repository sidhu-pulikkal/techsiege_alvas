'use client';

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { ASSUMPTIONS } from '@/config/assumptions';
import { COMMODITIES } from '@/config/commodities';
import {
  DEMO_INITIAL_SIM_TIME_ISO,
  DEMO_SHIPMENTS,
} from '@/config/demoShipments';
import { addMinutesISO } from '@/lib/time';
import {
  AuditRecord,
  MarketPriceRecord,
  OptimiserWeights,
  RouteData,
  ScenarioParams,
  ScreenId,
  Shipment,
  SimEvent,
  SimEventType,
  SimSpeed,
  SourceFetchResult,
  SourceStatusChip,
  FaultLevel,
} from '@/lib/types';
import { CorridorWeatherData } from '@/lib/weather';

export interface ShipmentPriceBundle {
  primaryMarket: MarketPriceRecord;
  alternativeMarkets: MarketPriceRecord[];
  scope: 'Destination State' | 'All-India' | 'Fallback Default';
  source: 'LIVE_API' | 'FALLBACK';
  fetchedAt: string;
  provider: string;
  note: string;
}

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
  weatherByShipment: Record<string, CorridorWeatherData>;
  pricesByShipment: Record<string, ShipmentPriceBundle>;
  scenarioParams: ScenarioParams;
  weights: OptimiserWeights;
  auditLog: AuditRecord[];
  liveLoading: boolean;

  setActiveScreen: (screen: ScreenId) => void;
  setSelectedShipmentId: (id: string) => void;
  togglePlaying: () => void;
  setPlaying: (playing: boolean) => void;
  setSimSpeed: (speed: SimSpeed) => void;
  tickSimClock: (realElapsedSeconds?: number) => void;
  setSimTime: (iso: string) => void;
  setFaultLevel: (level: FaultLevel) => void;
  setDemoGuideOpen: (open: boolean) => void;
  setScenarioParams: (partial: Partial<ScenarioParams>) => void;
  resetScenarioParams: () => void;
  setWeights: (partial: Partial<OptimiserWeights>) => void;
  resetWeights: () => void;
  recordDecision: (record: Omit<AuditRecord, 'id' | 'timestamp'>) => void;
  addSimEvent: (
    shipmentId: string,
    type: SimEventType,
    durationMinutes: number,
    severity: number,
    label: string
  ) => void;
  removeSimEvent: (shipmentId: string, eventId: string) => void;
  addShipment: (shipment: Shipment) => void;
  fetchLiveForShipment: (shipment: Shipment) => Promise<void>;
  refreshAllLiveData: () => Promise<void>;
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
    provider: 'ChillGuard Sine Curve (30°C ± 5°C)',
    fetchedAt: DEMO_INITIAL_SIM_TIME_ISO,
    note: 'Loading weather status...',
  },
  prices: {
    key: 'prices',
    label: 'Prices',
    source: 'FALLBACK',
    provider: 'Editable ASSUMED Commodity Defaults',
    fetchedAt: DEMO_INITIAL_SIM_TIME_ISO,
    note: 'Loading mandi prices...',
  },
  routing: {
    key: 'routing',
    label: 'Routing',
    source: 'FALLBACK',
    provider: 'Straight-line × 1.3 road factor',
    fetchedAt: DEMO_INITIAL_SIM_TIME_ISO,
    note: 'Loading OSRM corridor route...',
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
    (set, get) => ({
      activeScreen: 'command-centre',
      selectedShipmentId: DEMO_SHIPMENTS[0].id,
      shipments: DEMO_SHIPMENTS,
      simTime: DEMO_INITIAL_SIM_TIME_ISO,
      isPlaying: false,
      simSpeed: 300,
      faultLevel: 'Off',
      demoGuideOpen: false,
      sourceStatuses: INITIAL_SOURCE_STATUSES,
      weatherByShipment: {},
      pricesByShipment: {},
      scenarioParams: { ...ASSUMPTIONS.defaultScenarioParams },
      weights: { ...ASSUMPTIONS.defaultWeights },
      auditLog: [],
      liveLoading: false,

      setActiveScreen: (screen) => set({ activeScreen: screen }),
      setSelectedShipmentId: (id) => set({ selectedShipmentId: id }),
      togglePlaying: () => set((s) => ({ isPlaying: !s.isPlaying })),
      setPlaying: (playing) => set({ isPlaying: playing }),
      setSimSpeed: (speed) => set({ simSpeed: speed }),
      tickSimClock: (realElapsedSeconds = 1) =>
        set((s) => {
          const simMinutesDelta = (realElapsedSeconds * s.simSpeed) / 60;
          const nextTime = addMinutesISO(s.simTime, simMinutesDelta);
          return {
            simTime: nextTime,
            sourceStatuses: {
              ...s.sourceStatuses,
              gps: {
                ...s.sourceStatuses.gps,
                fetchedAt: nextTime,
              },
            },
          };
        }),
      setSimTime: (iso) => set({ simTime: iso }),
      setFaultLevel: (level) => set({ faultLevel: level }),
      setDemoGuideOpen: (open) => set({ demoGuideOpen: open }),
      setScenarioParams: (partial) =>
        set((s) => ({
          scenarioParams: { ...s.scenarioParams, ...partial },
        })),
      resetScenarioParams: () =>
        set({ scenarioParams: { ...ASSUMPTIONS.defaultScenarioParams } }),
      setWeights: (partial) =>
        set((s) => ({
          weights: { ...s.weights, ...partial },
        })),
      resetWeights: () => set({ weights: { ...ASSUMPTIONS.defaultWeights } }),
      recordDecision: (record) =>
        set((s) => {
          const entry: AuditRecord = {
            ...record,
            id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            timestamp: new Date().toISOString(),
          };
          return {
            auditLog: [entry, ...s.auditLog],
            shipments:
              record.decisionStatus === 'approved'
                ? s.shipments.map((sh) =>
                    sh.id === record.shipmentId
                      ? { ...sh, status: 'action_approved' }
                      : sh
                  )
                : s.shipments,
          };
        }),

      addSimEvent: (shipmentId, type, durationMinutes, severity, label) =>
        set((s) => {
          const newEvent: SimEvent = {
            id: `ev-${type}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            type,
            startSimTime: s.simTime,
            durationMinutes,
            severity,
            source: 'SIMULATED',
            label,
          };
          return {
            shipments: s.shipments.map((sh) =>
              sh.id === shipmentId
                ? { ...sh, events: [...sh.events, newEvent] }
                : sh
            ),
          };
        }),

      removeSimEvent: (shipmentId, eventId) =>
        set((s) => ({
          shipments: s.shipments.map((sh) =>
            sh.id === shipmentId
              ? {
                  ...sh,
                  events: sh.events.filter((ev) => ev.id !== eventId),
                }
              : sh
          ),
        })),

      addShipment: (shipment) =>
        set((s) => ({
          shipments: [...s.shipments, shipment],
          selectedShipmentId: shipment.id,
        })),

      fetchLiveForShipment: async (shipment) => {
        const commodity = COMMODITIES[shipment.commodityId];
        try {
          const [routeRes, weatherRes, pricesRes] = await Promise.all([
            fetch(
              `/api/routing?originLat=${shipment.origin.lat}&originLon=${shipment.origin.lon}&destLat=${shipment.destination.lat}&destLon=${shipment.destination.lon}&originName=${encodeURIComponent(
                shipment.origin.name
              )}&destName=${encodeURIComponent(shipment.destination.name)}`
            ).then((r) => r.json() as Promise<SourceFetchResult<RouteData>>),
            fetch(
              `/api/weather?mode=corridor&originLat=${shipment.origin.lat}&originLon=${shipment.origin.lon}&destLat=${shipment.destination.lat}&destLon=${shipment.destination.lon}&startIso=${encodeURIComponent(
                shipment.plannedDeparture
              )}`
            ).then(
              (r) => r.json() as Promise<SourceFetchResult<CorridorWeatherData>>
            ),
            fetch(
              `/api/prices?commodityId=${shipment.commodityId}&commodity=${encodeURIComponent(
                commodity.priceQueryName
              )}&state=${encodeURIComponent(shipment.destination.state)}`
            ).then(
              (r) =>
                r.json() as Promise<{
                  data: {
                    primaryMarket: MarketPriceRecord;
                    alternativeMarkets: MarketPriceRecord[];
                    scope: 'Destination State' | 'All-India' | 'Fallback Default';
                  };
                  source: 'LIVE_API' | 'FALLBACK';
                  fetchedAt: string;
                  provider: string;
                  note: string;
                }>
            ),
          ]);

          set((s) => ({
            shipments: s.shipments.map((sh) =>
              sh.id === shipment.id && routeRes?.data
                ? { ...sh, route: routeRes.data }
                : sh
            ),
            weatherByShipment: {
              ...s.weatherByShipment,
              ...(weatherRes?.data ? { [shipment.id]: weatherRes.data } : {}),
            },
            pricesByShipment: {
              ...s.pricesByShipment,
              ...(pricesRes?.data
                ? {
                    [shipment.id]: {
                      ...pricesRes.data,
                      source: pricesRes.source,
                      fetchedAt: pricesRes.fetchedAt,
                      provider: pricesRes.provider,
                      note: pricesRes.note,
                    },
                  }
                : {}),
            },
            sourceStatuses: {
              ...s.sourceStatuses,
              routing: routeRes
                ? {
                    key: 'routing',
                    label: 'Routing',
                    source: routeRes.source,
                    provider: routeRes.provider,
                    fetchedAt: routeRes.fetchedAt,
                    note: routeRes.note,
                  }
                : s.sourceStatuses.routing,
              weather: weatherRes
                ? {
                    key: 'weather',
                    label: 'Weather',
                    source: weatherRes.source,
                    provider: weatherRes.provider,
                    fetchedAt: weatherRes.fetchedAt,
                    note: weatherRes.note,
                  }
                : s.sourceStatuses.weather,
              prices: pricesRes
                ? {
                    key: 'prices',
                    label: 'Prices',
                    source: pricesRes.source,
                    provider: pricesRes.provider,
                    fetchedAt: pricesRes.fetchedAt,
                    note: pricesRes.note,
                  }
                : s.sourceStatuses.prices,
            },
          }));
        } catch {
          // Safe fallback already exists in initial state
        }
      },

      refreshAllLiveData: async () => {
        set({ liveLoading: true });
        try {
          const currentShipments = get().shipments;
          await Promise.all(
            currentShipments.map((sh) => get().fetchLiveForShipment(sh))
          );
        } finally {
          set({ liveLoading: false });
        }
      },

      resetDemoState: () => {
        set({
          selectedShipmentId: DEMO_SHIPMENTS[0].id,
          shipments: DEMO_SHIPMENTS,
          simTime: DEMO_INITIAL_SIM_TIME_ISO,
          isPlaying: false,
          simSpeed: 300,
          faultLevel: 'Off',
          weatherByShipment: {},
          pricesByShipment: {},
          scenarioParams: { ...ASSUMPTIONS.defaultScenarioParams },
          weights: { ...ASSUMPTIONS.defaultWeights },
        });
        void get().refreshAllLiveData();
      },
    }),
    {
      name: 'chillguard-state-v2',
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
        shipments: state.shipments,
        simTime: state.simTime,
        simSpeed: state.simSpeed,
        faultLevel: state.faultLevel,
        weights: state.weights,
        auditLog: state.auditLog,
      }),
    }
  )
);
