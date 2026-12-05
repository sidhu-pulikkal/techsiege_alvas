import { GeoPoint, RouteData, Shipment } from '@/lib/types';

/**
 * Great-circle Haversine distance in kilometers between two coordinates.
 */
export function haversineKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLon * sinDLon;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Generates an interpolated straight-line fallback route using a 1.3x road factor at 45 km/h.
 */
export function buildFallbackRoute(
  origin: GeoPoint,
  destination: GeoPoint,
  fetchedAt: string
): RouteData {
  const straightKm = haversineKm(origin, destination);
  const distanceKm = Math.max(1, Number((straightKm * 1.3).toFixed(1)));
  const avgSpeedKmh = 45;
  const durationHours = Number((distanceKm / avgSpeedKmh).toFixed(2));

  const segments = 24;
  const coordinates: [number, number][] = [];
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    coordinates.push([
      Number((origin.lat + (destination.lat - origin.lat) * t).toFixed(5)),
      Number((origin.lon + (destination.lon - origin.lon) * t).toFixed(5)),
    ]);
  }

  return {
    coordinates,
    distanceKm,
    durationHours,
    avgSpeedKmh,
    source: 'FALLBACK',
    provider: 'Straight-line × 1.3 road factor',
    fetchedAt,
    note: 'Fallback road estimate (45 km/h avg) prior to live OSRM routing.',
  };
}

/**
 * Fixed ISO anchor so initial SSR and client hydration always match identically.
 * 2026-12-04T04:30:00.000Z = 10:00 AM IST departure; initial sim clock = 12:00 PM IST.
 */
export const DEMO_ANCHOR_DEPARTURE_ISO = '2026-12-04T04:30:00.000Z';
export const DEMO_INITIAL_SIM_TIME_ISO = '2026-12-04T06:30:00.000Z';

export const DEMO_SHIPMENTS: Shipment[] = [
  {
    id: 'CG-2026-0001',
    commodityId: 'tomato',
    variety: 'Hybrid Roma',
    quantityKg: 2000,
    harvestDate: '2026-12-01',
    initialQuality: 74,
    origin: {
      name: 'Kolar',
      state: 'Karnataka',
      lat: 13.1357,
      lon: 78.1292,
    },
    destination: {
      name: 'Chennai Koyambedu Market',
      state: 'Tamil Nadu',
      lat: 13.0694,
      lon: 80.1948,
    },
    route: buildFallbackRoute(
      { name: 'Kolar', state: 'Karnataka', lat: 13.1357, lon: 78.1292 },
      { name: 'Chennai Koyambedu Market', state: 'Tamil Nadu', lat: 13.0694, lon: 80.1948 },
      DEMO_INITIAL_SIM_TIME_ISO
    ),
    plannedDeparture: DEMO_ANCHOR_DEPARTURE_ISO,
    seed: 202601,
    events: [],
    status: 'in_transit',
  },
  {
    id: 'CG-2026-0002',
    commodityId: 'banana_green',
    variety: 'Grand Naine',
    quantityKg: 1500,
    harvestDate: '2026-12-03',
    initialQuality: 96,
    origin: {
      name: 'Jalgaon',
      state: 'Maharashtra',
      lat: 21.0077,
      lon: 75.5626,
    },
    destination: {
      name: 'Mumbai Vashi APMC',
      state: 'Maharashtra',
      lat: 19.0765,
      lon: 72.9985,
    },
    route: buildFallbackRoute(
      { name: 'Jalgaon', state: 'Maharashtra', lat: 21.0077, lon: 75.5626 },
      { name: 'Mumbai Vashi APMC', state: 'Maharashtra', lat: 19.0765, lon: 72.9985 },
      DEMO_INITIAL_SIM_TIME_ISO
    ),
    plannedDeparture: '2026-12-04T03:00:00.000Z',
    seed: 202602,
    events: [],
    status: 'in_transit',
  },
  {
    id: 'CG-2026-0003',
    commodityId: 'leafy_greens',
    variety: 'Fresh Palak',
    quantityKg: 800,
    harvestDate: '2026-12-04',
    initialQuality: 94,
    origin: {
      name: 'Nashik',
      state: 'Maharashtra',
      lat: 19.9975,
      lon: 73.7898,
    },
    destination: {
      name: 'Mumbai Vashi APMC',
      state: 'Maharashtra',
      lat: 19.0765,
      lon: 72.9985,
    },
    route: buildFallbackRoute(
      { name: 'Nashik', state: 'Maharashtra', lat: 19.9975, lon: 73.7898 },
      { name: 'Mumbai Vashi APMC', state: 'Maharashtra', lat: 19.0765, lon: 72.9985 },
      DEMO_INITIAL_SIM_TIME_ISO
    ),
    plannedDeparture: '2026-12-04T05:00:00.000Z',
    seed: 202603,
    events: [],
    status: 'in_transit',
  },
];
