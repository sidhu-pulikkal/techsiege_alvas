import { DataSourceType } from '@/lib/types';

export interface WeatherForecastPoint {
  isoTime: string;
  originTempC: number;
  destTempC: number;
}

export interface CorridorWeatherData {
  originCurrentC: number;
  destCurrentC: number;
  forecastPoints: WeatherForecastPoint[];
  source: 'LIVE_API' | 'FALLBACK';
  provider: string;
  fetchedAt: string;
  note: string;
}

const FORECAST_MS_CACHE = new WeakMap<WeatherForecastPoint[], Float64Array>();

function getForecastTimestampsMs(pts: WeatherForecastPoint[]): Float64Array {
  const hit = FORECAST_MS_CACHE.get(pts);
  if (hit) return hit;
  const arr = new Float64Array(pts.length);
  for (let i = 0; i < pts.length; i += 1) {
    arr[i] = new Date(pts[i].isoTime).getTime();
  }
  FORECAST_MS_CACHE.set(pts, arr);
  return arr;
}

export function fallbackAmbientTempFromMs(targetMs: number): number {
  const utcMinutes = ((Math.floor(targetMs / 60_000) % 1440) + 1440) % 1440;
  // 09:00 UTC = 14:30 IST peak
  const phase = ((utcMinutes - 9 * 60) / (24 * 60)) * 2 * Math.PI + Math.PI / 2;
  return Number((30 + 5 * Math.sin(phase)).toFixed(2));
}

/**
 * Fallback ambient temperature: smooth daily sine curve around 30°C ± 5°C
 * peaking at 14:30 IST (09:00 UTC).
 */
export function fallbackAmbientTempC(isoTime: string): number {
  return fallbackAmbientTempFromMs(new Date(isoTime).getTime());
}

export function buildFallbackWeatherData(
  fetchedAt: string,
  note = 'Daily 30°C ± 5°C fallback curve active.'
): CorridorWeatherData {
  const points: WeatherForecastPoint[] = [];
  const startMs = new Date(fetchedAt).getTime();
  // Cover 5 days in 3-hour steps centered around fetchedAt (-12h .. +120h)
  for (let h = -12; h <= 120; h += 3) {
    const isoTime = new Date(startMs + h * 3600_000).toISOString();
    const temp = fallbackAmbientTempC(isoTime);
    points.push({
      isoTime,
      originTempC: temp,
      destTempC: Number((temp + 0.6).toFixed(2)),
    });
  }

  const nowTemp = fallbackAmbientTempC(fetchedAt);
  return {
    originCurrentC: nowTemp,
    destCurrentC: Number((nowTemp + 0.6).toFixed(2)),
    forecastPoints: points,
    source: 'FALLBACK',
    provider: 'ChillGuard Sine Curve (30°C ± 5°C)',
    fetchedAt,
    note,
  };
}

/**
 * Evaluates ambient temperature at numeric epoch `targetMs` and route progress `p` in [0, 1].
 */
export function getBlendedAmbientTempAtMs(
  targetMs: number,
  progress: number,
  weather?: CorridorWeatherData
): { tempC: number; source: DataSourceType } {
  const p = Math.max(0, Math.min(1, progress));
  if (!weather || weather.source === 'FALLBACK' || weather.forecastPoints.length === 0) {
    return {
      tempC: fallbackAmbientTempFromMs(targetMs),
      source: 'FALLBACK',
    };
  }

  const pts = weather.forecastPoints;
  const ptsMs = getForecastTimestampsMs(pts);

  if (targetMs <= ptsMs[0]) {
    const blended = pts[0].originTempC * (1 - p) + pts[0].destTempC * p;
    return { tempC: Number(blended.toFixed(2)), source: 'LIVE_API' };
  }

  const lastIdx = pts.length - 1;
  if (targetMs > ptsMs[lastIdx]) {
    const last = pts[lastIdx];
    const blended = last.originTempC * (1 - p) + last.destTempC * p;
    return { tempC: Number(blended.toFixed(2)), source: 'LIVE_API' };
  }

  let lo = 0;
  let hi = lastIdx - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (ptsMs[mid + 1] >= targetMs) {
      hi = mid;
    } else {
      lo = mid + 1;
    }
  }

  const i = lo;
  const t0 = ptsMs[i];
  const t1 = ptsMs[i + 1];
  const ratio = t1 > t0 ? (targetMs - t0) / (t1 - t0) : 0;
  const originTemp =
    pts[i].originTempC + (pts[i + 1].originTempC - pts[i].originTempC) * ratio;
  const destTemp =
    pts[i].destTempC + (pts[i + 1].destTempC - pts[i].destTempC) * ratio;
  const blended = originTemp * (1 - p) + destTemp * p;
  return { tempC: Number(blended.toFixed(2)), source: 'LIVE_API' };
}

/**
 * Evaluates ambient temperature at timestamp `isoTime` and route progress `p` in [0, 1],
 * blending origin and destination forecasts linearly by route progress.
 */
export function getBlendedAmbientTempC(
  isoTime: string,
  progress: number,
  weather?: CorridorWeatherData
): { tempC: number; source: DataSourceType } {
  return getBlendedAmbientTempAtMs(new Date(isoTime).getTime(), progress, weather);
}
