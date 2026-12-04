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
    <div className="flex h-[340px] w-full items-center justify-center rounded-md border border-[#DDE4E5] bg-[#F5F7F7] text-xs text-[#627075]">
      Loading fleet route map...
    </div>
  ),
});

export function FleetMap(props: FleetMapProps) {
  return <FleetMapInner {...props} />;
}
