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
    <div className="flex h-[400px] w-full items-center justify-center rounded-md border border-[#DDE4E5] bg-[#F5F7F7] text-xs text-[#627075]">
      Loading shipment corridor map...
    </div>
  ),
});

export function TwinMap(props: TwinMapProps) {
  return <TwinMapInner {...props} />;
}
