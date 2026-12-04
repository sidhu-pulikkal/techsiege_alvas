'use client';

import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import L from 'leaflet';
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
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  const centerLat = snapshot.position.lat;
  const centerLon = snapshot.position.lon;
  const initialCenterRef = useRef<[number, number]>([centerLat, centerLon]);

  useEffect(() => {
    initialCenterRef.current = [centerLat, centerLon];
  }, [centerLat, centerLon]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const mapNode = document.createElement('div');
    mapNode.className = 'cg-dark-map h-[320px] w-full rounded-xl';
    host.innerHTML = '';
    host.appendChild(mapNode);

    const map = L.map(mapNode, {
      center: initialCenterRef.current,
      zoom: 10,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerRef.current = group;

    return () => {
      group.clearLayers();
      map.remove();
      mapNode.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, [shipment.id]);

  useEffect(() => {
    const group = layerRef.current;
    if (!group) return;
    group.clearLayers();

    L.circle([snapshot.position.lat, snapshot.position.lon], {
      radius: maxDistanceKm * 1000,
      color: '#28D7C0',
      weight: 1.5,
      dashArray: '5 5',
      fillColor: '#28D7C0',
      fillOpacity: 0.08,
    }).addTo(group);

    L.marker([snapshot.position.lat, snapshot.position.lon], {
      icon: createVehiclePin(),
    })
      .bindPopup(
        `<div class="text-xs text-[#080D18]"><strong>${shipment.id} Vehicle (SIMULATED)</strong><div>Rescue origin centroid</div></div>`
      )
      .addTo(group);

    for (const { partner, allocatedKg } of allocations) {
      L.marker([partner.lat, partner.lon], {
        icon: createPartnerPin(allocatedKg),
      })
        .bindPopup(
          `<div class="space-y-0.5 text-xs text-[#080D18]">
            <div class="font-bold">${partner.name}</div>
            <div>${partner.type} • ${partner.distanceKm} km away</div>
            <div>Allocated: <strong>${allocatedKg} kg</strong> / Cap ${partner.capacityKg} kg</div>
            <div class="text-[10px] font-semibold text-amber-700">${partner.verificationBadge}</div>
          </div>`
        )
        .addTo(group);
    }
  }, [shipment.id, snapshot.position.lat, snapshot.position.lon, allocations, maxDistanceKm]);

  return (
    <div
      ref={hostRef}
      className="h-[320px] w-full overflow-hidden rounded-xl bg-[var(--cg-surface-2)]"
    />
  );
}
