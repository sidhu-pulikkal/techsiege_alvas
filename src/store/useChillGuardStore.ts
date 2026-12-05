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

const PENDING_WRITES = new Map<string, string>();
const WRITE_TIMERS = new Map<string, number>();
let flushHookRegistered = false;

function flushPendingStorageWrites() {
  if (typeof window === 'undefined') return;
  for (const [key, timerId] of WRITE_TIMERS.entries()) {
    window.clearTimeout(timerId);
    WRITE_TIMERS.delete(key);
  }
  for (const [key, value] of PENDING_WRITES.entries()) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Ignore quota/storage errors safely
    }
    PENDING_WRITES.delete(key);
  }
}

function createDebouncedLocalStorage() {
  if (typeof window === 'undefined') {
    return {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
    };
  }

  if (!flushHookRegistered) {
    flushHookRegistered = true;
    window.addEventListener('pagehide', flushPendingStorageWrites);
    window.addEventListener('beforeunload', flushPendingStorageWrites);
  }

  return {
    getItem: (name: string) => PENDING_WRITES.get(name) ?? window.localStorage.getItem(name),
    setItem: (name: string, value: string) => {
      PENDING_WRITES.set(name, value);
      const existing = WRITE_TIMERS.get(name);
      if (existing !== undefined) {
        window.clearTimeout(existing);
      }
      const id = window.setTimeout(() => {
        WRITE_TIMERS.delete(name);
        const latest = PENDING_WRITES.get(name);
        if (latest !== undefined) {
          PENDING_WRITES.delete(name);
          try {
            window.localStorage.setItem(name, latest);
          } catch {
            // Ignore quota/storage errors safely
          }
        }
      }, 500);
      WRITE_TIMERS.set(name, id);
    },
    removeItem: (name: string) => {
      PENDING_WRITES.delete(name);
      const existing = WRITE_TIMERS.get(name);
      if (existing !== undefined) {
        window.clearTimeout(existing);
        WRITE_TIMERS.delete(name);
      }
      window.localStorage.removeItem(name);
    },
  };
}

async function fetchShipmentLiveBundle(shipment: Shipment) {
  const commodity = COMMODITIES[shipment.commodityId];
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

  return { shipmentId: shipment.id, routeRes, weatherRes, pricesRes };
}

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
        try {
          const { routeRes, weatherRes, pricesRes } =
            await fetchShipmentLiveBundle(shipment);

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
          const settled = await Promise.allSettled(
            currentShipments.map((sh) => fetchShipmentLiveBundle(sh))
          );

          const fulfilled = settled
            .filter(
              (
                r
              ): r is PromiseFulfilledResult<
                Awaited<ReturnType<typeof fetchShipmentLiveBundle>>
              > => r.status === 'fulfilled'
            )
            .map((r) => r.value);

          if (fulfilled.length > 0) {
            const byId = new Map(fulfilled.map((item) => [item.shipmentId, item]));
            const last = fulfilled[fulfilled.length - 1];
            set((s) => {
              const nextWeather = { ...s.weatherByShipment };
              const nextPrices = { ...s.pricesByShipment };
              for (const item of fulfilled) {
                if (item.weatherRes?.data) {
                  nextWeather[item.shipmentId] = item.weatherRes.data;
                }
                if (item.pricesRes?.data) {
                  nextPrices[item.shipmentId] = {
                    ...item.pricesRes.data,
                    source: item.pricesRes.source,
                    fetchedAt: item.pricesRes.fetchedAt,
                    provider: item.pricesRes.provider,
                    note: item.pricesRes.note,
                  };
                }
              }

              return {
                shipments: s.shipments.map((sh) => {
                  const found = byId.get(sh.id);
                  return found?.routeRes?.data
                    ? { ...sh, route: found.routeRes.data }
                    : sh;
                }),
                weatherByShipment: nextWeather,
                pricesByShipment: nextPrices,
                sourceStatuses: {
                  ...s.sourceStatuses,
                  routing: last.routeRes
                    ? {
                        key: 'routing',
                        label: 'Routing',
                        source: last.routeRes.source,
                        provider: last.routeRes.provider,
                        fetchedAt: last.routeRes.fetchedAt,
                        note: last.routeRes.note,
                      }
                    : s.sourceStatuses.routing,
                  weather: last.weatherRes
                    ? {
                        key: 'weather',
                        label: 'Weather',
                        source: last.weatherRes.source,
                        provider: last.weatherRes.provider,
                        fetchedAt: last.weatherRes.fetchedAt,
                        note: last.weatherRes.note,
                      }
                    : s.sourceStatuses.weather,
                  prices: last.pricesRes
                    ? {
                        key: 'prices',
                        label: 'Prices',
                        source: last.pricesRes.source,
                        provider: last.pricesRes.provider,
                        fetchedAt: last.pricesRes.fetchedAt,
                        note: last.pricesRes.note,
                      }
                    : s.sourceStatuses.prices,
                },
              };
            });
          }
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
      storage: createJSONStorage(() => createDebouncedLocalStorage()),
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
