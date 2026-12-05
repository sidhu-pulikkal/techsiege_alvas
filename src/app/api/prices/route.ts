import { NextResponse } from 'next/server';
import { COMMODITIES } from '@/config/commodities';
import { fetchWithFallback } from '@/lib/fetchWithFallback';
import { CommodityId, MarketPriceRecord } from '@/lib/types';

interface CacheEntry {
  expiresAt: number;
  payload: PricesApiResponse;
}

export interface PricesApiResponse {
  data: {
    primaryMarket: MarketPriceRecord;
    alternativeMarkets: MarketPriceRecord[];
    scope: 'Destination State' | 'All-India' | 'Fallback Default';
  };
  source: 'LIVE_API' | 'FALLBACK';
  fetchedAt: string;
  provider: string;
  note: string;
}

const PRICES_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const pricesCache = new Map<string, CacheEntry>();

const FALLBACK_ALT_MARKETS_BY_STATE: Record<
  string,
  { market: string; district: string; state: string; lat: number; lon: number; mult: number }[]
> = {
  'Tamil Nadu': [
    { market: 'Vellore Mandi', district: 'Vellore', state: 'Tamil Nadu', lat: 12.9165, lon: 79.1325, mult: 0.96 },
    { market: 'Hosur Vegetable Market', district: 'Krishnagiri', state: 'Tamil Nadu', lat: 12.7409, lon: 77.8253, mult: 0.92 },
    { market: 'Krishnagiri Uzhavar Sandhai', district: 'Krishnagiri', state: 'Tamil Nadu', lat: 12.5186, lon: 78.2137, mult: 0.9 },
    { market: 'Tiruvannamalai Market', district: 'Tiruvannamalai', state: 'Tamil Nadu', lat: 12.2253, lon: 79.0747, mult: 0.89 },
    { market: 'Salem Regulated Market', district: 'Salem', state: 'Tamil Nadu', lat: 11.6643, lon: 78.146, mult: 0.94 },
  ],
  Maharashtra: [
    { market: 'Pune Gultekdi APMC', district: 'Pune', state: 'Maharashtra', lat: 18.4878, lon: 73.8685, mult: 0.95 },
    { market: 'Thane APMC Market', district: 'Thane', state: 'Maharashtra', lat: 19.2183, lon: 72.9781, mult: 0.98 },
    { market: 'Kalyan Wholesale Mandi', district: 'Thane', state: 'Maharashtra', lat: 19.2403, lon: 73.1305, mult: 0.93 },
    { market: 'Nashik Panchavati APMC', district: 'Nashik', state: 'Maharashtra', lat: 20.008, lon: 73.792, mult: 0.91 },
    { market: 'Aurangabad APMC', district: 'Chhatrapati Sambhajinagar', state: 'Maharashtra', lat: 19.8762, lon: 75.3433, mult: 0.89 },
  ],
};

function buildFallbackPriceResponse(
  commodityId: CommodityId,
  state: string,
  note: string
): PricesApiResponse {
  const commodity = COMMODITIES[commodityId] ?? COMMODITIES.tomato;
  const basePrice = commodity.fallbackPricePerKg;
  const nowDate = new Date().toISOString().slice(0, 10);

  const altHubs =
    FALLBACK_ALT_MARKETS_BY_STATE[state] ??
    FALLBACK_ALT_MARKETS_BY_STATE['Tamil Nadu'];

  const primaryMarket: MarketPriceRecord = {
    state,
    district: state === 'Maharashtra' ? 'Mumbai' : 'Chennai',
    market:
      state === 'Maharashtra'
        ? 'Mumbai Vashi APMC (Assumed Default)'
        : 'Chennai Koyambedu (Assumed Default)',
    commodity: commodity.priceQueryName,
    variety: 'FAQ',
    grade: 'Medium',
    arrivalDate: nowDate,
    minPricePerKg: Number((basePrice * 0.85).toFixed(2)),
    maxPricePerKg: Number((basePrice * 1.15).toFixed(2)),
    modalPricePerKg: basePrice,
    scope: 'Fallback Default',
  };

  const alternativeMarkets: MarketPriceRecord[] = altHubs.map((hub) => {
    const modal = Number((basePrice * hub.mult).toFixed(2));
    return {
      state: hub.state,
      district: hub.district,
      market: hub.market,
      commodity: commodity.priceQueryName,
      variety: 'FAQ',
      grade: 'Medium',
      arrivalDate: nowDate,
      minPricePerKg: Number((modal * 0.85).toFixed(2)),
      maxPricePerKg: Number((modal * 1.12).toFixed(2)),
      modalPricePerKg: modal,
      lat: hub.lat,
      lon: hub.lon,
      scope: 'Fallback Default',
    };
  });

  return {
    data: {
      primaryMarket,
      alternativeMarkets,
      scope: 'Fallback Default',
    },
    source: 'FALLBACK',
    fetchedAt: new Date().toISOString(),
    provider: 'Editable ASSUMED Commodity Defaults',
    note,
  };
}

interface DataGovRecord {
  state?: string;
  district?: string;
  market?: string;
  commodity?: string;
  variety?: string;
  grade?: string;
  arrival_date?: string;
  min_price?: string | number;
  max_price?: string | number;
  modal_price?: string | number;
}

interface DataGovResponse {
  records?: DataGovRecord[];
}

async function geocodeMarket(
  market: string,
  district: string,
  state: string,
  openWeatherKey: string
): Promise<{ lat: number; lon: number } | null> {
  if (!openWeatherKey) return null;
  const queries = [
    `${market},${district},${state},IN`,
    `${district},${state},IN`,
  ];
  for (const q of queries) {
    const res = await fetchWithFallback<{ lat: number; lon: number } | null>({
      url: `https://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(
        q
      )}&limit=1&appid=${encodeURIComponent(openWeatherKey)}`,
      provider: 'OpenWeatherMap Geocoding',
      fallbackProvider: 'None',
      fallbackData: null,
      fallbackNote: 'Geocode miss',
      parse: (json) => {
        if (!Array.isArray(json) || json.length === 0) return null;
        const first = json[0] as { lat?: number; lon?: number };
        if (typeof first.lat === 'number' && typeof first.lon === 'number') {
          return { lat: first.lat, lon: first.lon };
        }
        return null;
      },
    });
    if (res.source === 'LIVE_API' && res.data) {
      return res.data;
    }
  }
  return null;
}

function mapDataGovRecords(
  records: DataGovRecord[],
  scope: 'Destination State' | 'All-India'
): MarketPriceRecord[] {
  const mapped: MarketPriceRecord[] = [];
  for (const r of records) {
    const modalQ = Number(r.modal_price);
    const minQ = Number(r.min_price);
    const maxQ = Number(r.max_price);
    if (!Number.isFinite(modalQ) || modalQ <= 0) continue;
    mapped.push({
      state: r.state ?? 'Unknown',
      district: r.district ?? 'Unknown',
      market: r.market ?? 'Mandi',
      commodity: r.commodity ?? '',
      variety: r.variety ?? 'Standard',
      grade: r.grade ?? 'FAQ',
      arrivalDate: r.arrival_date ?? 'N/A',
      minPricePerKg: Number(
        ((Number.isFinite(minQ) ? minQ : modalQ * 0.9) / 100).toFixed(2)
      ),
      maxPricePerKg: Number(
        ((Number.isFinite(maxQ) ? maxQ : modalQ * 1.1) / 100).toFixed(2)
      ),
      modalPricePerKg: Number((modalQ / 100).toFixed(2)),
      scope,
    });
  }
  return mapped.sort((a, b) => b.modalPricePerKg - a.modalPricePerKg);
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const commodityIdParam = (searchParams.get('commodityId') ?? 'tomato') as CommodityId;
  const commodityCfg = COMMODITIES[commodityIdParam] ?? COMMODITIES.tomato;
  const commodityQuery = searchParams.get('commodity') ?? commodityCfg.priceQueryName;
  const state = (searchParams.get('state') ?? 'Tamil Nadu').trim();

  const cacheKey = `${commodityQuery.toLowerCase()}::${state.toLowerCase()}`;
  const cached = pricesCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json(cached.payload);
  }

  const dataGovKey = process.env.DATA_GOV_IN_API_KEY?.trim() ?? '';
  const openWeatherKey = process.env.OPENWEATHER_API_KEY?.trim() ?? '';

  if (!dataGovKey) {
    const fallbackPayload = buildFallbackPriceResponse(
      commodityCfg.id,
      state,
      'DATA_GOV_IN_API_KEY empty in .env.local; using ASSUMED fallback prices.'
    );
    return NextResponse.json(fallbackPayload);
  }

  // First try destination state filter (brackets URL-encoded as required)
  const baseResource =
    'https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070';
  const stateUrl = `${baseResource}?api-key=${encodeURIComponent(
    dataGovKey
  )}&format=json&limit=200&filters%5Bcommodity%5D=${encodeURIComponent(
    commodityQuery
  )}&filters%5Bstate%5D=${encodeURIComponent(state)}`;

  const stateRes = await fetchWithFallback<MarketPriceRecord[]>({
    url: stateUrl,
    provider: 'data.gov.in Agmarknet',
    fallbackProvider: 'Fallback',
    fallbackData: [],
    fallbackNote: 'State query returned empty or failed.',
    parse: (json) => {
      const parsed = json as DataGovResponse;
      return mapDataGovRecords(parsed.records ?? [], 'Destination State');
    },
  });

  let records = stateRes.data;
  let scope: 'Destination State' | 'All-India' = 'Destination State';
  let liveSucceeded = stateRes.source === 'LIVE_API' && records.length > 0;

  // Retry without state filter if state returned nothing
  if (records.length === 0) {
    const allIndiaUrl = `${baseResource}?api-key=${encodeURIComponent(
      dataGovKey
    )}&format=json&limit=200&filters%5Bcommodity%5D=${encodeURIComponent(
      commodityQuery
    )}`;

    const allIndiaRes = await fetchWithFallback<MarketPriceRecord[]>({
      url: allIndiaUrl,
      provider: 'data.gov.in Agmarknet (All-India)',
      fallbackProvider: 'Fallback',
      fallbackData: [],
      fallbackNote: 'All-India retry returned empty or failed.',
      parse: (json) => {
        const parsed = json as DataGovResponse;
        return mapDataGovRecords(parsed.records ?? [], 'All-India');
      },
    });

    if (allIndiaRes.source === 'LIVE_API' && allIndiaRes.data.length > 0) {
      records = allIndiaRes.data;
      scope = 'All-India';
      liveSucceeded = true;
    }
  }

  if (!liveSucceeded || records.length === 0) {
    const fallbackPayload = buildFallbackPriceResponse(
      commodityCfg.id,
      state,
      'Agmarknet returned no live records or failed; using ASSUMED fallback prices.'
    );
    pricesCache.set(cacheKey, {
      expiresAt: Date.now() + PRICES_CACHE_TTL_MS,
      payload: fallbackPayload,
    });
    return NextResponse.json(fallbackPayload);
  }

  // Deduplicate by market name keeping top modal prices
  const uniqueMarkets: MarketPriceRecord[] = [];
  const seenMarketNames = new Set<string>();
  for (const rec of records) {
    const mKey = `${rec.market}-${rec.district}`.toLowerCase();
    if (!seenMarketNames.has(mKey)) {
      seenMarketNames.add(mKey);
      uniqueMarkets.push(rec);
    }
  }

  const primaryMarket = uniqueMarkets[0];
  const altCandidates =
    uniqueMarkets.length > 1 ? uniqueMarkets.slice(1, 6) : uniqueMarkets.slice(0, 5);
  const geocodedAlts: MarketPriceRecord[] = [];
  for (const marketRec of altCandidates) {
    const coords = await geocodeMarket(
      marketRec.market,
      marketRec.district,
      marketRec.state,
      openWeatherKey
    );
    if (coords) {
      geocodedAlts.push({ ...marketRec, lat: coords.lat, lon: coords.lon });
    }
  }

  // If OpenWeather key was unavailable to geocode top-5 markets, attach fallback coordinates so map remains non-empty
  const altFallbackPool =
    FALLBACK_ALT_MARKETS_BY_STATE[state] ??
    FALLBACK_ALT_MARKETS_BY_STATE['Tamil Nadu'];

  const alternativeMarkets =
    geocodedAlts.length > 0
      ? geocodedAlts
      : altCandidates.map((m, idx) => {
          const fallbackHub = altFallbackPool[idx % altFallbackPool.length];
          return {
            ...m,
            lat: fallbackHub.lat,
            lon: fallbackHub.lon,
          };
        });

  const payload: PricesApiResponse = {
    data: {
      primaryMarket,
      alternativeMarkets,
      scope,
    },
    source: 'LIVE_API',
    fetchedAt: new Date().toISOString(),
    provider: `data.gov.in Agmarknet (${scope})`,
    note: `Live mandi prices (${uniqueMarkets.length} markets; ${scope}).`,
  };

  pricesCache.set(cacheKey, {
    expiresAt: Date.now() + PRICES_CACHE_TTL_MS,
    payload,
  });

  return NextResponse.json(payload);
}
