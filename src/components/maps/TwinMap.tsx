'use client';

import dynamic from 'next/dynamic';
import { MarketPriceRecord, Shipment, TwinSnapshot } from '@/lib/types';

export interface TwinMapProps {
  shipment: Shipment;
  snapshot: TwinSnapshot;
  trailCoordinates: [number, number][];
  alternativeMarkets: MarketPriceRecord[];
}

const TwinMapInner = dynamic(() => import('./TwinMapInner'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[340px] w-full animate-pulse items-center justify-center rounded-xl border border-white/[0.06] bg-[#0C1729] text-xs text-[#8FA3BF]">
      Loading CARTO dark shipment route map...
    </div>
  ),
});

export function TwinMap(props: TwinMapProps) {
  return <TwinMapInner {...props} />;
}
