'use client';

import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { COMMODITIES } from '@/config/commodities';
import { RiskLevel, Shipment, TwinSnapshot } from '@/lib/types';

interface FleetMapItem {
  shipment: Shipment;
  snapshot: TwinSnapshot;
}

const RISK_COLORS: Record<RiskLevel, string> = {
  Good: '#28D7C0',
  Watch: '#F5B942',
  'At risk': '#FF8A4C',
  Critical: '#FF5470',
};

function createTruckIcon(risk: RiskLevel, headingDeg: number, selected: boolean) {
  const color = RISK_COLORS[risk];
  const ring = selected ? 'rgba(255,255,255,0.95)' : 'rgba(8,13,24,0.9)';
  const size = selected ? 34 : 28;
  return L.divIcon({
    className: 'chillguard-truck-icon',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};border:2.5px solid ${ring};box-shadow:0 0 14px ${color}88;display:flex;align-items:center;justify-content:center;transition:transform 0.6s linear;">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" style="transform:rotate(${headingDeg}deg)">
        <path d="M12 3l6 15-6-3-6 3 6-15z" fill="#080D18"/>
      </svg>
    </div>`,
  });
}

function createPinIcon(color: string, label: string) {
  return L.divIcon({
    className: 'chillguard-pin-icon',
    iconSize: [14, 14],
    iconAnchor: [7, 7],
    html: `<div title="${label}" style="width:12px;height:12px;border-radius:9999px;background:${color};border:2px solid #080D18;box-shadow:0 0 8px ${color}66;"></div>`,
  });
}

export default function FleetMapInner({
  items,
  selectedShipmentId,
  onSelectShipment,
}: {
  items: FleetMapItem[];
  selectedShipmentId: string;
  onSelectShipment: (id: string) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelectShipment);

  useEffect(() => {
    onSelectRef.current = onSelectShipment;
  }, [onSelectShipment]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const mapNode = document.createElement('div');
    mapNode.className = 'cg-dark-map h-[340px] w-full rounded-xl';
    host.innerHTML = '';
    host.appendChild(mapNode);

    const map = L.map(mapNode, {
      center: [16.8, 76.5],
      zoom: 5,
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
  }, []);

  useEffect(() => {
    const group = layerRef.current;
    if (!group) return;
    group.clearLayers();

    for (const { shipment, snapshot } of items) {
      const isSelected = shipment.id === selectedShipmentId;
      const color = RISK_COLORS[snapshot.riskLevel];
      const commodity = COMMODITIES[shipment.commodityId];

      L.polyline(shipment.route.coordinates, {
        color: isSelected ? color : '#4D9CFF',
        weight: isSelected ? 4 : 2,
        opacity: isSelected ? 0.85 : 0.4,
        dashArray: shipment.route.source === 'FALLBACK' ? '6 6' : undefined,
      }).addTo(group);

      L.marker([shipment.origin.lat, shipment.origin.lon], {
        icon: createPinIcon('#4D9CFF', shipment.origin.name),
      })
        .bindPopup(
          `<div class="text-xs text-[#080D18]"><strong>Origin:</strong> ${shipment.origin.name}</div>`
        )
        .addTo(group);

      L.marker([shipment.destination.lat, shipment.destination.lon], {
        icon: createPinIcon('#28D7C0', shipment.destination.name),
      })
        .bindPopup(
          `<div class="text-xs text-[#080D18]"><strong>Destination:</strong> ${shipment.destination.name}</div>`
        )
        .addTo(group);

      L.marker([snapshot.position.lat, snapshot.position.lon], {
        icon: createTruckIcon(
          snapshot.riskLevel,
          snapshot.position.headingDeg,
          isSelected
        ),
      })
        .on('click', () => onSelectRef.current(shipment.id))
        .bindPopup(
          `<div class="space-y-1 text-xs text-[#080D18]">
            <div class="font-bold">${shipment.id} — ${commodity.name}</div>
            <div>Risk: <strong>${snapshot.riskLevel}</strong> (QI ${snapshot.qualityIndex.toFixed(1)})</div>
            <div>Temp: ${snapshot.latestTemp?.toFixed(1) ?? 'N/A'}°C • Speed ${snapshot.speedKmh} km/h</div>
            <div class="text-[10px] text-slate-600">GPS: SIMULATED (${Math.round(snapshot.position.progress * 100)}% complete)</div>
          </div>`
        )
        .addTo(group);
    }
  }, [items, selectedShipmentId]);

  return (
    <div
      ref={hostRef}
      className="h-[340px] w-full overflow-hidden rounded-xl bg-[var(--cg-surface-2)]"
    />
  );
}
