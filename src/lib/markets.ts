import { COMMODITIES } from '@/config/commodities';
import { MarketPriceRecord, Shipment } from '@/lib/types';

export interface MarketPriceSummary {
  primaryMarket: MarketPriceRecord;
  alternativeMarkets: MarketPriceRecord[];
  source: 'LIVE_API' | 'FALLBACK';
  scope: 'Destination State' | 'All-India' | 'Fallback Default';
}

const DEFAULT_ALT_COORDS: Record<
  string,
  { market: string; district: string; state: string; lat: number; lon: number; mult: number }[]
> = {
  'Tamil Nadu': [
    { market: 'Vellore Mandi', district: 'Vellore', state: 'Tamil Nadu', lat: 12.9165, lon: 79.1325, mult: 0.88 },
    { market: 'Hosur Vegetable Market', district: 'Krishnagiri', state: 'Tamil Nadu', lat: 12.7409, lon: 77.8253, mult: 0.90 },
    { market: 'Krishnagiri Uzhavar Sandhai', district: 'Krishnagiri', state: 'Tamil Nadu', lat: 12.5186, lon: 78.2137, mult: 0.87 },
  ],
  Maharashtra: [
    { market: 'Pune Gultekdi APMC', district: 'Pune', state: 'Maharashtra', lat: 18.4878, lon: 73.8685, mult: 0.95 },
    { market: 'Thane APMC Market', district: 'Thane', state: 'Maharashtra', lat: 19.2183, lon: 72.9781, mult: 0.98 },
    { market: 'Kalyan Wholesale Mandi', district: 'Thane', state: 'Maharashtra', lat: 19.2403, lon: 73.1305, mult: 0.93 },
  ],
};

/**
 * Resolves market pricing cleanly from live/cached store bundle or commodity ASSUMED defaults.
 */
export function resolveShipmentMarkets(
  shipment: Shipment,
  bundle?: {
    primaryMarket: MarketPriceRecord;
    alternativeMarkets: MarketPriceRecord[];
    source: 'LIVE_API' | 'FALLBACK';
    scope: 'Destination State' | 'All-India' | 'Fallback Default';
  }
): MarketPriceSummary {
  if (bundle) {
    return {
      primaryMarket: bundle.primaryMarket,
      alternativeMarkets: bundle.alternativeMarkets,
      source: bundle.source,
      scope: bundle.scope,
    };
  }

  const commodity = COMMODITIES[shipment.commodityId];
  const basePrice = commodity.fallbackPricePerKg;
  const hubs =
    DEFAULT_ALT_COORDS[shipment.destination.state] ??
    DEFAULT_ALT_COORDS['Tamil Nadu'];

  return {
    primaryMarket: {
      state: shipment.destination.state,
      district: shipment.destination.name,
      market: `${shipment.destination.name} (Assumed Default)`,
      commodity: commodity.priceQueryName,
      variety: shipment.variety,
      grade: 'FAQ',
      arrivalDate: shipment.harvestDate,
      minPricePerKg: Number((basePrice * 0.85).toFixed(2)),
      maxPricePerKg: Number((basePrice * 1.15).toFixed(2)),
      modalPricePerKg: basePrice,
      lat: shipment.destination.lat,
      lon: shipment.destination.lon,
      scope: 'Fallback Default',
    },
    alternativeMarkets: hubs.map((h) => ({
      state: h.state,
      district: h.district,
      market: h.market,
      commodity: commodity.priceQueryName,
      variety: shipment.variety,
      grade: 'FAQ',
      arrivalDate: shipment.harvestDate,
      minPricePerKg: Number((basePrice * h.mult * 0.85).toFixed(2)),
      maxPricePerKg: Number((basePrice * h.mult * 1.12).toFixed(2)),
      modalPricePerKg: Number((basePrice * h.mult).toFixed(2)),
      lat: h.lat,
      lon: h.lon,
      scope: 'Fallback Default',
    })),
    source: 'FALLBACK',
    scope: 'Fallback Default',
  };
}
