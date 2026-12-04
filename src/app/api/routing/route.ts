import { NextResponse } from 'next/server';
import { buildFallbackRoute } from '@/config/demoShipments';
import { fetchWithFallback } from '@/lib/fetchWithFallback';
import { GeoPoint, RouteData, SourceFetchResult } from '@/lib/types';

interface CacheEntry {
  expiresAt: number;
  payload: SourceFetchResult<RouteData>;
}

const ROUTING_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const routingCache = new Map<string, CacheEntry>();

interface OsrmResponse {
  code?: string;
  routes?: {
    distance?: number;
    duration?: number;
    geometry?: {
      coordinates?: [number, number][];
    };
  }[];
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const originLat = Number(searchParams.get('originLat') ?? '13.1357');
  const originLon = Number(searchParams.get('originLon') ?? '78.1292');
  const destLat = Number(searchParams.get('destLat') ?? '13.0694');
  const destLon = Number(searchParams.get('destLon') ?? '80.1948');
  const originName = searchParams.get('originName') ?? 'Origin';
  const destName = searchParams.get('destName') ?? 'Destination';

  const origin: GeoPoint = {
    name: originName,
    state: 'India',
    lat: originLat,
    lon: originLon,
  };
  const destination: GeoPoint = {
    name: destName,
    state: 'India',
    lat: destLat,
    lon: destLon,
  };

  const cacheKey = `${originLat.toFixed(4)},${originLon.toFixed(
    4
  )}->${destLat.toFixed(4)},${destLon.toFixed(4)}`;
  const cached = routingCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json(cached.payload);
  }

  const nowIso = new Date().toISOString();
  const fallbackRoute = buildFallbackRoute(origin, destination, nowIso);

  const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${originLon},${originLat};${destLon},${destLat}?overview=full&geometries=geojson`;

  const result = await fetchWithFallback<RouteData>({
    url: osrmUrl,
    timeoutMs: 6000,
    provider: 'OSRM Public Routing',
    fallbackProvider: fallbackRoute.provider,
    fallbackData: fallbackRoute,
    fallbackNote: 'using straight-line × 1.3 road factor at 45 km/h.',
    parse: (json) => {
      const parsed = json as OsrmResponse;
      const route = parsed?.routes?.[0];
      const rawCoords = route?.geometry?.coordinates;
      if (
        parsed?.code !== 'Ok' ||
        !route ||
        !Array.isArray(rawCoords) ||
        rawCoords.length < 2 ||
        typeof route.distance !== 'number' ||
        typeof route.duration !== 'number'
      ) {
        throw new Error('Invalid OSRM route payload');
      }

      const distanceKm = Math.max(1, Number((route.distance / 1000).toFixed(1)));
      const durationHours = Math.max(
        0.1,
        Number((route.duration / 3600).toFixed(2))
      );
      const avgSpeedKmh = Math.max(
        15,
        Math.min(85, Math.round(distanceKm / durationHours))
      );

      // OSRM returns [lon, lat]; convert to [lat, lon] for Leaflet & simulation
      const coordinates: [number, number][] = rawCoords.map(([lon, lat]) => [
        lat,
        lon,
      ]);

      return {
        coordinates,
        distanceKm,
        durationHours,
        avgSpeedKmh,
        source: 'LIVE_API',
        provider: 'OSRM Public Server',
        fetchedAt: new Date().toISOString(),
        note: 'Live OSRM driving route geometry.',
      };
    },
  });

  routingCache.set(cacheKey, {
    expiresAt: Date.now() + ROUTING_CACHE_TTL_MS,
    payload: result,
  });

  return NextResponse.json(result);
}
