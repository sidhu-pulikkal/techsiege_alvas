'use client';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { memo, useEffect, useRef } from 'react';
import { RescueAllocation, Shipment, TwinSnapshot } from '@/lib/types';

interface PartnerEntry {
  marker: L.Marker;
  iconKey: string;
  popupKey: string;
}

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

function RescueMapInner({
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
  const circleRef = useRef<L.Circle | null>(null);
  const vehicleRef = useRef<L.Marker | null>(null);
  const partnersGroupRef = useRef<L.LayerGroup | null>(null);
  const partnerEntriesRef = useRef<Map<string, PartnerEntry>>(new Map());
  const vehiclePopupIdRef = useRef<string>('');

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
    const partnerEntries = partnerEntriesRef.current;
    partnersGroupRef.current = group;
    mapRef.current = map;

    return () => {
      circleRef.current?.remove();
      vehicleRef.current?.remove();
      circleRef.current = null;
      vehicleRef.current = null;
      partnerEntries.clear();
      group.clearLayers();
      map.remove();
      mapNode.remove();
      mapRef.current = null;
      partnersGroupRef.current = null;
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
    const map = mapRef.current;
    const group = partnersGroupRef.current;
    if (!map || !group) return;

    const pos: [number, number] = [snapshot.position.lat, snapshot.position.lon];

    if (!circleRef.current) {
      circleRef.current = L.circle(pos, {
        radius: maxDistanceKm * 1000,
        color: '#1F5C66',
        weight: 1.5,
        dashArray: '5 5',
        fillColor: '#1F5C66',
        fillOpacity: 0.08,
      }).addTo(map);
    } else {
      circleRef.current.setLatLng(pos);
      circleRef.current.setRadius(maxDistanceKm * 1000);
    }

    if (!vehicleRef.current) {
      vehicleRef.current = L.marker(pos, {
        icon: createVehiclePin(),
      })
        .bindPopup(
          createPopupElement([
            { text: `${shipment.id} Vehicle (SIMULATED)`, bold: true },
            { text: 'Rescue origin centroid' },
          ])
        )
        .addTo(map);
      vehiclePopupIdRef.current = shipment.id;
    } else {
      vehicleRef.current.setLatLng(pos);
      if (vehiclePopupIdRef.current !== shipment.id) {
        vehicleRef.current.setPopupContent(
          createPopupElement([
            { text: `${shipment.id} Vehicle (SIMULATED)`, bold: true },
            { text: 'Rescue origin centroid' },
          ])
        );
        vehiclePopupIdRef.current = shipment.id;
      }
    }

    const entries = partnerEntriesRef.current;
    const activeIds = new Set(allocations.map((a) => a.partner.id));
    for (const [id, entry] of entries.entries()) {
      if (!activeIds.has(id)) {
        group.removeLayer(entry.marker);
        entries.delete(id);
      }
    }

    for (const { partner, allocatedKg } of allocations) {
      const iconKey = allocatedKg > 0 ? 'active' : 'idle';
      const popupKey = `${partner.lat}:${partner.lon}:${allocatedKg}`;
      const existing = entries.get(partner.id);

      if (!existing) {
        const marker = L.marker([partner.lat, partner.lon], {
          icon: createPartnerPin(allocatedKg),
        })
          .bindPopup(
            createPopupElement([
              { text: partner.name, bold: true },
              { text: `${partner.type} | ${partner.distanceKm} km away` },
              { text: `Allocated: ${allocatedKg} kg / Cap ${partner.capacityKg} kg` },
              { text: partner.verificationBadge, muted: true },
            ])
          )
          .addTo(group);
        entries.set(partner.id, { marker, iconKey, popupKey });
      } else {
        existing.marker.setLatLng([partner.lat, partner.lon]);
        if (existing.iconKey !== iconKey) {
          existing.marker.setIcon(createPartnerPin(allocatedKg));
          existing.iconKey = iconKey;
        }
        if (existing.popupKey !== popupKey) {
          existing.marker.setPopupContent(
            createPopupElement([
              { text: partner.name, bold: true },
              { text: `${partner.type} | ${partner.distanceKm} km away` },
              { text: `Allocated: ${allocatedKg} kg / Cap ${partner.capacityKg} kg` },
              { text: partner.verificationBadge, muted: true },
            ])
          );
          existing.popupKey = popupKey;
        }
      }
    }
  }, [shipment.id, snapshot, allocations, maxDistanceKm]);

  return (
    <div
      ref={hostRef}
      className="h-[320px] w-full overflow-hidden rounded-md border border-[#DDE4E5] bg-[#EDF1F1]"
    />
  );
}

export default memo(RescueMapInner);
