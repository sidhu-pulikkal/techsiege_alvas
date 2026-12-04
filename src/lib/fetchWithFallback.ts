import { SourceFetchResult } from '@/lib/types';

export interface FetchWithFallbackOptions<T> {
  url?: string;
  timeoutMs?: number;
  provider: string;
  fallbackProvider: string;
  fallbackData: T;
  fallbackNote: string;
  skipReason?: string;
  parse: (json: unknown) => T;
}

/**
 * Fetches JSON from an external API with a strict timeout (default 6 seconds).
 * Always returns a typed SourceFetchResult tagged LIVE_API or FALLBACK so
 * upstream failures never crash ChillGuard.
 */
export async function fetchWithFallback<T>(
  options: FetchWithFallbackOptions<T>
): Promise<SourceFetchResult<T>> {
  const {
    url,
    timeoutMs = 6000,
    provider,
    fallbackProvider,
    fallbackData,
    fallbackNote,
    skipReason,
    parse,
  } = options;

  const nowIso = new Date().toISOString();

  if (skipReason || !url) {
    return {
      data: fallbackData,
      source: 'FALLBACK',
      fetchedAt: nowIso,
      note: skipReason ?? fallbackNote,
      provider: fallbackProvider,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
      },
    });

    if (!res.ok) {
      return {
        data: fallbackData,
        source: 'FALLBACK',
        fetchedAt: nowIso,
        note: `${provider} returned HTTP ${res.status}; using fallback.`,
        provider: fallbackProvider,
      };
    }

    const json: unknown = await res.json();
    const parsed = parse(json);

    return {
      data: parsed,
      source: 'LIVE_API',
      fetchedAt: nowIso,
      note: `Live response from ${provider}.`,
      provider,
    };
  } catch (err) {
    const message =
      err instanceof Error && err.name === 'AbortError'
        ? `${provider} timed out after ${Math.round(timeoutMs / 1000)}s`
        : `${provider} request unavailable`;
    return {
      data: fallbackData,
      source: 'FALLBACK',
      fetchedAt: nowIso,
      note: `${message}; ${fallbackNote}`,
      provider: fallbackProvider,
    };
  } finally {
    clearTimeout(timer);
  }
}
