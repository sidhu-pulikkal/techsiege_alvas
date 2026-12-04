'use client';

import dynamic from 'next/dynamic';
import { Shipment, TwinSnapshot } from '@/lib/types';

export interface FleetMapProps {
  items: { shipment: Shipment; snapshot: TwinSnapshot }[];
  selectedShipmentId: string;
  onSelectShipment: (id: string) => void;
}

const FleetMapInner = dynamic(() => import('./FleetMapInner'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[340px] w-full animate-pulse items-center justify-center rounded-xl border border-white/[0.06] bg-[#0C1729] text-xs text-[#8FA3BF]">
      Loading CARTO dark fleet map...
    </div>
  ),
});

export function FleetMap(props: FleetMapProps) {
  return <FleetMapInner {...props} />;
}
