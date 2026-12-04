import { CommodityConfig, CommodityId } from '@/lib/types';

/**
 * Editable commodity shelf-life & storage assumptions (labelled ASSUMED in UI).
 * Illustrative parameters — not validated; verify against ICAR/FAO post-harvest
 * sources before making any claim.
 */
export const COMMODITIES: Record<CommodityId, CommodityConfig> = {
  tomato: {
    id: 'tomato',
    name: 'Tomato',
    tRefC: 12,
    slRefDays: 14,
    q10: 2.2,
    setpointC: 12,
    chillInjuryBelowC: 8,
    priceQueryName: 'Tomato',
    fallbackPricePerKg: 28,
  },
  banana_green: {
    id: 'banana_green',
    name: 'Banana (green)',
    tRefC: 14,
    slRefDays: 14,
    q10: 2.5,
    setpointC: 14,
    chillInjuryBelowC: 12,
    priceQueryName: 'Banana',
    fallbackPricePerKg: 34,
  },
  leafy_greens: {
    id: 'leafy_greens',
    name: 'Leafy greens',
    tRefC: 2,
    slRefDays: 10,
    q10: 3.0,
    setpointC: 2,
    chillInjuryBelowC: null,
    priceQueryName: 'Spinach',
    fallbackPricePerKg: 42,
  },
};

export const COMMODITY_LIST: CommodityConfig[] = Object.values(COMMODITIES);
