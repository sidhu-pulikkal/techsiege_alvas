import { NextResponse } from 'next/server';
import { fetchWithFallback } from '@/lib/fetchWithFallback';
import { GeoPoint } from '@/lib/types';
import {
  buildFallbackWeatherData,
  CorridorWeatherData,
  WeatherForecastPoint,
} from '@/lib/weather';

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const WEATHER_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const weatherCache = new Map<string, CacheEntry<unknown>>();

const PRESET_INDIA_HUBS: Record<string, GeoPoint> = {
  kolar: { name: 'Kolar', state: 'Karnataka', lat: 13.1357, lon: 78.1292 },
  chennai: {
    name: 'Chennai Koyambedu',
    state: 'Tamil Nadu',
    lat: 13.0694,
    lon: 80.1948,
  },
  bengaluru: { name: 'Bengaluru', state: 'Karnataka', lat: 12.9716, lon: 77.5946 },
  bangalore: { name: 'Bengaluru', state: 'Karnataka', lat: 12.9716, lon: 77.5946 },
  jalgaon: { name: 'Jalgaon', state: 'Maharashtra', lat: 21.0077, lon: 75.5626 },
  mumbai: {
    name: 'Mumbai Vashi APMC',
    state: 'Maharashtra',
    lat: 19.0765,
    lon: 72.9985,
  },
  nashik: { name: 'Nashik', state: 'Maharashtra', lat: 19.9975, lon: 73.7898 },
  pune: { name: 'Pune', state: 'Maharashtra', lat: 18.5204, lon: 73.8567 },
  hosur: { name: 'Hosur', state: 'Tamil Nadu', lat: 12.7409, lon: 77.8253 },
  vellore: { name: 'Vellore', state: 'Tamil Nadu', lat: 12.9165, lon: 79.1325 },
  salem: { name: 'Salem', state: 'Tamil Nadu', lat: 11.6643, lon: 78.146 },
  hyderabad: { name: 'Hyderabad', state: 'Telangana', lat: 17.385, lon: 78.4867 },
};

function findFallbackHub(query: string): GeoPoint | null {
  const normalized = query.trim().toLowerCase();
  for (const [key, point] of Object.entries(PRESET_INDIA_HUBS)) {
    if (normalized.includes(key)) {
      return point;
    }
  }
  return null;
}

interface OpenWeatherCurrentJson {
  main?: { temp?: number };
}

interface OpenWeatherForecastJson {
  list?: { dt: number; main?: { temp?: number } }[];
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get('mode') ?? 'corridor';
  const apiKey = process.env.OPENWEATHER_API_KEY?.trim() ?? '';

  if (mode === 'geocode') {
    const place = (searchParams.get('q') ?? '').trim();
    if (!place) {
      return NextResponse.json(
        { error: 'Missing query parameter q' },
        { status: 400 }
      );
    }

    const cacheKey = `geo:${place.toLowerCase()}`;
    const cached = weatherCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return NextResponse.json(cached.value);
    }

    const fallbackHub = findFallbackHub(place);
    const fallbackGeo: GeoPoint = fallbackHub ?? {
      name: place,
      state: 'India',
      lat: 13.0827,
      lon: 80.2707,
    };

    const geoResult = await fetchWithFallback<GeoPoint>({
      url: apiKey
        ? `https://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(
            `${place},IN`
          )}&limit=1&appid=${encodeURIComponent(apiKey)}`
        : undefined,
      provider: 'OpenWeatherMap Geocoding',
      fallbackProvider: fallbackHub
        ? 'ChillGuard Preset Hub Fallback'
        : 'Default India Centroid Fallback',
      fallbackData: fallbackGeo,
      fallbackNote: fallbackHub
        ? `Using built-in coordinates for ${fallbackHub.name}.`
        : 'No OpenWeather key or hub match; using fallback coordinates.',
      skipReason: apiKey
        ? undefined
        : 'OPENWEATHER_API_KEY not configured in .env.local',
      parse: (json) => {
        if (!Array.isArray(json) || json.length === 0) {
          throw new Error('Place not found');
        }
        const first = json[0] as {
          name?: string;
          lat?: number;
          lon?: number;
          state?: string;
        };
        if (typeof first.lat !== 'number' || typeof first.lon !== 'number') {
          throw new Error('Invalid geocode coordinates');
        }
        return {
          name: first.name ?? place,
          state: first.state ?? 'India',
          lat: first.lat,
          lon: first.lon,
        };
      },
    });

    weatherCache.set(cacheKey, {
      expiresAt: Date.now() + WEATHER_CACHE_TTL_MS,
      value: geoResult,
    });
    return NextResponse.json(geoResult);
  }

  // Corridor mode: current + 5d/3h forecast for origin & destination
  const originLat = Number(searchParams.get('originLat') ?? '13.1357');
  const originLon = Number(searchParams.get('originLon') ?? '78.1292');
  const destLat = Number(searchParams.get('destLat') ?? '13.0694');
  const destLon = Number(searchParams.get('destLon') ?? '80.1948');
  const anchorIso =
    searchParams.get('startIso') ?? new Date().toISOString();

  const cacheKey = `corridor:${originLat.toFixed(2)},${originLon.toFixed(
    2
  )}->${destLat.toFixed(2)},${destLon.toFixed(2)}`;
  const cached = weatherCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json(cached.value);
  }

  const fallback = buildFallbackWeatherData(
    anchorIso,
    apiKey
      ? 'OpenWeatherMap request unavailable; using daily 30°C ± 5°C curve.'
      : 'OPENWEATHER_API_KEY empty in .env.local; using daily 30°C ± 5°C curve.'
  );

  if (!apiKey) {
    const responsePayload = {
      data: fallback,
      source: 'FALLBACK' as const,
      fetchedAt: new Date().toISOString(),
      provider: fallback.provider,
      note: fallback.note,
    };
    return NextResponse.json(responsePayload);
  }

  const originCurrentRes = await fetchWithFallback<number>({
    url: `https://api.openweathermap.org/data/2.5/weather?lat=${originLat}&lon=${originLon}&units=metric&appid=${encodeURIComponent(
      apiKey
    )}`,
    provider: 'OpenWeatherMap Current',
    fallbackProvider: fallback.provider,
    fallbackData: fallback.originCurrentC,
    fallbackNote: 'Using fallback ambient temperature.',
    parse: (json) => {
      const parsed = json as OpenWeatherCurrentJson;
      if (typeof parsed?.main?.temp !== 'number') {
        throw new Error('Missing current temp');
      }
      return parsed.main.temp;
    },
  });

  const destCurrentRes = await fetchWithFallback<number>({
    url: `https://api.openweathermap.org/data/2.5/weather?lat=${destLat}&lon=${destLon}&units=metric&appid=${encodeURIComponent(
      apiKey
    )}`,
    provider: 'OpenWeatherMap Current',
    fallbackProvider: fallback.provider,
    fallbackData: fallback.destCurrentC,
    fallbackNote: 'Using fallback ambient temperature.',
    parse: (json) => {
      const parsed = json as OpenWeatherCurrentJson;
      if (typeof parsed?.main?.temp !== 'number') {
        throw new Error('Missing current temp');
      }
      return parsed.main.temp;
    },
  });

  const originForecastRes = await fetchWithFallback<
    { isoTime: string; tempC: number }[]
  >({
    url: `https://api.openweathermap.org/data/2.5/forecast?lat=${originLat}&lon=${originLon}&units=metric&appid=${encodeURIComponent(
      apiKey
    )}`,
    provider: 'OpenWeatherMap 5d/3h Forecast',
    fallbackProvider: fallback.provider,
    fallbackData: [],
    fallbackNote: 'Forecast fallback.',
    parse: (json) => {
      const parsed = json as OpenWeatherForecastJson;
      if (!Array.isArray(parsed?.list)) throw new Error('Missing forecast list');
      return parsed.list
        .filter((item) => typeof item.main?.temp === 'number')
        .map((item) => ({
          isoTime: new Date(item.dt * 1000).toISOString(),
          tempC: item.main!.temp!,
        }));
    },
  });

  const destForecastRes = await fetchWithFallback<
    { isoTime: string; tempC: number }[]
  >({
    url: `https://api.openweathermap.org/data/2.5/forecast?lat=${destLat}&lon=${destLon}&units=metric&appid=${encodeURIComponent(
      apiKey
    )}`,
    provider: 'OpenWeatherMap 5d/3h Forecast',
    fallbackProvider: fallback.provider,
    fallbackData: [],
    fallbackNote: 'Forecast fallback.',
    parse: (json) => {
      const parsed = json as OpenWeatherForecastJson;
      if (!Array.isArray(parsed?.list)) throw new Error('Missing forecast list');
      return parsed.list
        .filter((item) => typeof item.main?.temp === 'number')
        .map((item) => ({
          isoTime: new Date(item.dt * 1000).toISOString(),
          tempC: item.main!.temp!,
        }));
    },
  });

  const isLive =
    originCurrentRes.source === 'LIVE_API' &&
    destCurrentRes.source === 'LIVE_API' &&
    originForecastRes.source === 'LIVE_API' &&
    destForecastRes.source === 'LIVE_API' &&
    originForecastRes.data.length > 0;

  if (!isLive) {
    const payload = {
      data: fallback,
      source: 'FALLBACK' as const,
      fetchedAt: new Date().toISOString(),
      provider: fallback.provider,
      note: originCurrentRes.note,
    };
    weatherCache.set(cacheKey, {
      expiresAt: Date.now() + WEATHER_CACHE_TTL_MS,
      value: payload,
    });
    return NextResponse.json(payload);
  }

  const nowIso = new Date().toISOString();
  const forecastPoints: WeatherForecastPoint[] = [
    {
      isoTime: nowIso,
      originTempC: originCurrentRes.data,
      destTempC: destCurrentRes.data,
    },
    ...originForecastRes.data.map((pt, idx) => ({
      isoTime: pt.isoTime,
      originTempC: pt.tempC,
      destTempC: destForecastRes.data[idx]?.tempC ?? destCurrentRes.data,
    })),
  ];

  const liveData: CorridorWeatherData = {
    originCurrentC: originCurrentRes.data,
    destCurrentC: destCurrentRes.data,
    forecastPoints,
    source: 'LIVE_API',
    provider: 'OpenWeatherMap',
    fetchedAt: nowIso,
    note: 'Live current & 5-day/3-hour OpenWeatherMap corridor forecast.',
  };

  const payload = {
    data: liveData,
    source: 'LIVE_API' as const,
    fetchedAt: nowIso,
    provider: 'OpenWeatherMap',
    note: liveData.note,
  };

  weatherCache.set(cacheKey, {
    expiresAt: Date.now() + WEATHER_CACHE_TTL_MS,
    value: payload,
  });

  return NextResponse.json(payload);
}
