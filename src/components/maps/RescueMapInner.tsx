'use client';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import {
  Circle,
  MapContainer,
  Marker,
  Popup,
  TileLayer,
} from 'react-leaflet';
import { RescueAllocation, Shipment, TwinSnapshot } from '@/lib/types';

function createVehiclePin() {
  return L.divIcon({
    className: 'chillguard-rescue-truck',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `<div style="width:28px;height:28px;border-radius:9999px;background:#4D9CFF;border:2.5px solid #FFFFFF;box-shadow:0 0 12px rgba(77,156,255,0.8);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:11px;color:#080D18;">T</div>`,
  });
}

function createPartnerPin(allocatedKg: number) {
  const active = allocatedKg > 0;
  const color = active ? '#28D7C0' : '#8FA3BF';
  return L.divIcon({
    className: 'chillguard-partner-pin',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    html: `<div style="width:24px;height:24px;border-radius:6px;background:${color};border:2px solid #080D18;box-shadow:0 0 10px ${color}88;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;color:#080D18;">R</div>`,
  });
}

export default function RescueMapInner({
  shipment,
  snapshot,
  allocations,
  maxDistanceKm,
}: {
  shipment: Shipment;
  snapshot: TwinSnapshot;
  allocations: RescueAllocation[];
  maxDistanceKm: number;
}) {
  return (
    <MapContainer
      key={`${shipment.id}-${snapshot.position.lat.toFixed(2)}`}
      center={[snapshot.position.lat, snapshot.position.lon]}
      zoom={10}
      className="cg-dark-map h-[320px] w-full rounded-xl bg-[#080D18]"
      scrollWheelZoom={true}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      <Circle
        center={[snapshot.position.lat, snapshot.position.lon]}
        radius={maxDistanceKm * 1000}
        pathOptions={{
          color: '#28D7C0',
          weight: 1.5,
          dashArray: '5 5',
          fillColor: '#28D7C0',
          fillOpacity: 0.06,
        }}
      />

      <Marker
        position={[snapshot.position.lat, snapshot.position.lon]}
        icon={createVehiclePin()}
      >
        <Popup>
          <div className="text-xs text-[#080D18]">
            <strong>{shipment.id} Vehicle (SIMULATED)</strong>
            <div>Rescue origin centroid</div>
          </div>
        </Popup>
      </Marker>

      {allocations.map(({ partner, allocatedKg }) => (
        <Marker
          key={partner.id}
          position={[partner.lat, partner.lon]}
          icon={createPartnerPin(allocatedKg)}
        >
          <Popup>
            <div className="space-y-0.5 text-xs text-[#080D18]">
              <div className="font-bold">{partner.name}</div>
              <div>
                {partner.type} • {partner.distanceKm} km away
              </div>
              <div>
                Allocated: <strong>{allocatedKg} kg</strong> / Cap{' '}
                {partner.capacityKg} kg
              </div>
              <div className="text-[10px] font-semibold text-amber-700">
                {partner.verificationBadge}
              </div>
            </div>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
