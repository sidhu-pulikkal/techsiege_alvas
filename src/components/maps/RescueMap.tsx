'use client';

import dynamic from 'next/dynamic';
import { RescueAllocation, Shipment, TwinSnapshot } from '@/lib/types';

const RescueMapInner = dynamic(() => import('./RescueMapInner'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[320px] w-full items-center justify-center rounded-md border border-[#DDE4E5] bg-[#F5F7F7] text-xs text-[#627075]">
      Loading rescue corridor map...
    </div>
  ),
});

export function RescueMap(props: {
  shipment: Shipment;
  snapshot: TwinSnapshot;
  allocations: RescueAllocation[];
  maxDistanceKm: number;
}) {
  return <RescueMapInner {...props} />;
}
