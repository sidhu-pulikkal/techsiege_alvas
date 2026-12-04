'use client';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useRef } from 'react';
import { RescueAllocation, Shipment, TwinSnapshot } from '@/lib/types';

function createVehiclePin() {
  return L.divIcon({
    className: 'chillguard-rescue-truck',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `<div style="width:28px;height:28px;border-radius:9999px;background:#153F46;border:2px solid #FFFFFF;box-shadow:0 1px 4px rgba(27,35,38,0.28);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:11px;color:#FFFFFF;">T</div>`,
  });
}

function createPartnerPin(allocatedKg: number) {
  const active = allocatedKg > 0;
  const bg = active ? '#1F5C66' : '#E2E8E9';
  const fg = active ? '#FFFFFF' : '#4B585C';
  const border = active ? '#FFFFFF' : '#9CA9AD';
  return L.divIcon({
    className: 'chillguard-partner-pin',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    html: `<div style="width:24px;height:24px;border-radius:5px;background:${bg};border:2px solid ${border};box-shadow:0 1px 3px rgba(27,35,38,0.2);display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;color:${fg};">R</div>`,
  });
}

function createPopupElement(lines: { text: string; bold?: boolean; muted?: boolean }[]) {
  const wrapper = document.createElement('div');
  wrapper.className = 'space-y-0.5 text-xs text-[#1B2326]';
  for (const line of lines) {
    const row = document.createElement('div');
    if (line.bold) row.className = 'font-semibold text-[#1B2326]';
    if (line.muted) row.className = 'text-[11px] font-medium text-[#9A6700]';
    row.textContent = line.text;
    wrapper.appendChild(row);
  }
  return wrapper;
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
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const mapNode = document.createElement('div');
    mapNode.className = 'cg-map-surface h-[320px] w-full rounded-md';
    host.appendChild(mapNode);

    const map = L.map(mapNode, {
      center: [snapshot.position.lat, snapshot.position.lon],
      zoom: 10,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      group.clearLayers();
      map.remove();
      mapNode.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
    // Initial map center updates when shipment.id changes below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setView([snapshot.position.lat, snapshot.position.lon], 10);
  }, [shipment.id, snapshot.position.lat, snapshot.position.lon]);

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    L.circle([snapshot.position.lat, snapshot.position.lon], {
      radius: maxDistanceKm * 1000,
      color: '#1F5C66',
      weight: 1.5,
      dashArray: '5 5',
      fillColor: '#1F5C66',
      fillOpacity: 0.08,
    }).addTo(group);

    const vehicleMarker = L.marker([snapshot.position.lat, snapshot.position.lon], {
      icon: createVehiclePin(),
    });
    vehicleMarker.bindPopup(
      createPopupElement([
        { text: `${shipment.id} Vehicle (SIMULATED)`, bold: true },
        { text: 'Rescue origin centroid' },
      ])
    );
    vehicleMarker.addTo(group);

    for (const { partner, allocatedKg } of allocations) {
      const partnerMarker = L.marker([partner.lat, partner.lon], {
        icon: createPartnerPin(allocatedKg),
      });
      partnerMarker.bindPopup(
        createPopupElement([
          { text: partner.name, bold: true },
          { text: `${partner.type} | ${partner.distanceKm} km away` },
          { text: `Allocated: ${allocatedKg} kg / Cap ${partner.capacityKg} kg` },
          { text: partner.verificationBadge, muted: true },
        ])
      );
      partnerMarker.addTo(group);
    }
  }, [shipment.id, snapshot, allocations, maxDistanceKm]);

  return (
    <div
      ref={hostRef}
      className="h-[320px] w-full overflow-hidden rounded-md border border-[#DDE4E5] bg-[#EDF1F1]"
    />
  );
}
