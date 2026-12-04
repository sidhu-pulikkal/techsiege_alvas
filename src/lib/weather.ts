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

/**
 * Fallback ambient temperature: smooth daily sine curve around 30°C ± 5°C
 * peaking at 14:30 IST (09:00 UTC).
 */
export function fallbackAmbientTempC(isoTime: string): number {
  const date = new Date(isoTime);
  const utcMinutes = date.getUTCHours() * 60 + date.getUTCMinutes();
  // 09:00 UTC = 14:30 IST peak
  const phase = ((utcMinutes - 9 * 60) / (24 * 60)) * 2 * Math.PI + Math.PI / 2;
  return Number((30 + 5 * Math.sin(phase)).toFixed(2));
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
 * Evaluates ambient temperature at timestamp `isoTime` and route progress `p` in [0, 1],
 * blending origin and destination forecasts linearly by route progress.
 */
export function getBlendedAmbientTempC(
  isoTime: string,
  progress: number,
  weather?: CorridorWeatherData
): { tempC: number; source: DataSourceType } {
  const p = Math.max(0, Math.min(1, progress));
  if (!weather || weather.source === 'FALLBACK' || weather.forecastPoints.length === 0) {
    return {
      tempC: fallbackAmbientTempC(isoTime),
      source: 'FALLBACK',
    };
  }

  const targetMs = new Date(isoTime).getTime();
  const pts = weather.forecastPoints;

  const firstMs = new Date(pts[0].isoTime).getTime();
  if (targetMs <= firstMs) {
    const blended = pts[0].originTempC * (1 - p) + pts[0].destTempC * p;
    return { tempC: Number(blended.toFixed(2)), source: 'LIVE_API' };
  }

  for (let i = 0; i < pts.length - 1; i += 1) {
    const t0 = new Date(pts[i].isoTime).getTime();
    const t1 = new Date(pts[i + 1].isoTime).getTime();
    if (targetMs >= t0 && targetMs <= t1) {
      const ratio = t1 > t0 ? (targetMs - t0) / (t1 - t0) : 0;
      const originTemp =
        pts[i].originTempC + (pts[i + 1].originTempC - pts[i].originTempC) * ratio;
      const destTemp =
        pts[i].destTempC + (pts[i + 1].destTempC - pts[i].destTempC) * ratio;
      const blended = originTemp * (1 - p) + destTemp * p;
      return { tempC: Number(blended.toFixed(2)), source: 'LIVE_API' };
    }
  }

  const last = pts[pts.length - 1];
  const blended = last.originTempC * (1 - p) + last.destTempC * p;
  return { tempC: Number(blended.toFixed(2)), source: 'LIVE_API' };
}
