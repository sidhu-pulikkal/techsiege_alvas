'use client';

import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import L from 'leaflet';
import {
  MarketPriceRecord,
  RiskLevel,
  Shipment,
  TwinSnapshot,
} from '@/lib/types';

const RISK_COLORS: Record<RiskLevel, string> = {
  Good: '#28D7C0',
  Watch: '#F5B942',
  'At risk': '#FF8A4C',
  Critical: '#FF5470',
};

function createTruckIcon(risk: RiskLevel, headingDeg: number) {
  const color = RISK_COLORS[risk];
  return L.divIcon({
    className: 'chillguard-twin-truck',
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    html: `<div style="width:34px;height:34px;border-radius:9999px;background:${color};border:2.5px solid #FFFFFF;box-shadow:0 0 16px ${color}AA;display:flex;align-items:center;justify-content:center;">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" style="transform:rotate(${headingDeg}deg)">
        <path d="M12 3l6 15-6-3-6 3 6-15z" fill="#080D18"/>
      </svg>
    </div>`,
  });
}

function createEndpointIcon(color: string, letter: string) {
  return L.divIcon({
    className: 'chillguard-endpoint-pin',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    html: `<div style="width:24px;height:24px;border-radius:9999px;background:#0B1322;border:2px solid ${color};color:${color};font-weight:700;font-size:11px;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(0,0,0,0.6);">${letter}</div>`,
  });
}

function createMarketIcon() {
  return L.divIcon({
    className: 'chillguard-market-pin',
    iconSize: [18, 18],
    iconAnchor: [9, 9],
    html: `<div style="width:16px;height:16px;border-radius:4px;transform:rotate(45deg);background:#F5B942;border:2px solid #080D18;box-shadow:0 0 10px rgba(245,185,66,0.6);"></div>`,
  });
}

export default function TwinMapInner({
  shipment,
  snapshot,
  trailCoordinates,
  alternativeMarkets,
}: {
  shipment: Shipment;
  snapshot: TwinSnapshot;
  trailCoordinates: [number, number][];
  alternativeMarkets: MarketPriceRecord[];
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  const centerLat = (shipment.origin.lat + shipment.destination.lat) / 2;
  const centerLon = (shipment.origin.lon + shipment.destination.lon) / 2;
  const initialCenterRef = useRef<[number, number]>([centerLat, centerLon]);

  useEffect(() => {
    initialCenterRef.current = [centerLat, centerLon];
  }, [centerLat, centerLon]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const mapNode = document.createElement('div');
    mapNode.className = 'cg-dark-map h-[340px] w-full rounded-xl';
    host.innerHTML = '';
    host.appendChild(mapNode);

    const map = L.map(mapNode, {
      center: initialCenterRef.current,
      zoom: 7,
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

    const color = RISK_COLORS[snapshot.riskLevel];

    L.polyline(shipment.route.coordinates, {
      color: '#4D9CFF',
      weight: 3,
      opacity: 0.45,
      dashArray: shipment.route.source === 'FALLBACK' ? '6 6' : undefined,
    }).addTo(group);

    if (trailCoordinates.length > 1) {
      L.polyline(trailCoordinates, {
        color,
        weight: 4,
        opacity: 0.95,
      }).addTo(group);
    }

    L.marker([shipment.origin.lat, shipment.origin.lon], {
      icon: createEndpointIcon('#4D9CFF', 'O'),
    })
      .bindPopup(
        `<div class="text-xs text-[#080D18]"><strong>Origin:</strong> ${shipment.origin.name}, ${shipment.origin.state}</div>`
      )
      .addTo(group);

    L.marker([shipment.destination.lat, shipment.destination.lon], {
      icon: createEndpointIcon('#28D7C0', 'D'),
    })
      .bindPopup(
        `<div class="text-xs text-[#080D18]"><strong>Destination:</strong> ${shipment.destination.name}, ${shipment.destination.state}</div>`
      )
      .addTo(group);

    for (const m of alternativeMarkets) {
      if (typeof m.lat !== 'number' || typeof m.lon !== 'number') continue;
      L.marker([m.lat, m.lon], {
        icon: createMarketIcon(),
      })
        .bindPopup(
          `<div class="space-y-0.5 text-xs text-[#080D18]">
            <div class="font-bold">${m.market}</div>
            <div>Modal: <strong>₹${m.modalPricePerKg}/kg</strong></div>
            <div class="text-[10px] text-slate-600">Arrival: ${m.arrivalDate} (${m.scope})</div>
          </div>`
        )
        .addTo(group);
    }

    L.marker([snapshot.position.lat, snapshot.position.lon], {
      icon: createTruckIcon(snapshot.riskLevel, snapshot.position.headingDeg),
    })
      .bindPopup(
        `<div class="space-y-1 text-xs text-[#080D18]">
          <div class="font-bold">${shipment.id} (SIMULATED GPS)</div>
          <div>Temp: ${snapshot.latestTemp?.toFixed(1) ?? 'N/A'}°C • QI: ${snapshot.qualityIndex.toFixed(1)}</div>
          <div>${snapshot.position.distanceCoveredKm} km covered • ${snapshot.position.distanceRemainingKm} km left</div>
        </div>`
      )
      .addTo(group);
  }, [shipment, snapshot, trailCoordinates, alternativeMarkets]);

  return (
    <div
      ref={hostRef}
      className="h-[340px] w-full overflow-hidden rounded-xl bg-[var(--cg-surface-2)]"
    />
  );
}
