'use client';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useRef } from 'react';
import {
  MarketPriceRecord,
  RiskLevel,
  Shipment,
  TwinSnapshot,
} from '@/lib/types';

const RISK_COLORS: Record<RiskLevel, string> = {
  Good: '#1F7A54',
  Watch: '#9A6700',
  'At risk': '#C05621',
  Critical: '#B91C1C',
};

function createTruckIcon(risk: RiskLevel, headingDeg: number) {
  const color = RISK_COLORS[risk];
  const safeHeading = Number.isFinite(headingDeg) ? headingDeg : 0;
  return L.divIcon({
    className: 'chillguard-twin-truck',
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    html: `<div style="width:32px;height:32px;border-radius:9999px;background:${color};border:2px solid #FFFFFF;box-shadow:0 1px 4px rgba(27,35,38,0.28);display:flex;align-items:center;justify-content:center;">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" style="transform:rotate(${safeHeading}deg)">
        <path d="M12 3l6 15-6-3-6 3 6-15z" fill="#FFFFFF"/>
      </svg>
    </div>`,
  });
}

function createEndpointIcon(color: string, letter: string) {
  return L.divIcon({
    className: 'chillguard-endpoint-pin',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    html: `<div style="width:24px;height:24px;border-radius:9999px;background:#FFFFFF;border:2px solid ${color};color:${color};font-weight:700;font-size:11px;display:flex;align-items:center;justify-content:center;box-shadow:0 1px 3px rgba(27,35,38,0.2);">${letter}</div>`,
  });
}

function createMarketIcon() {
  return L.divIcon({
    className: 'chillguard-market-pin',
    iconSize: [16, 16],
    iconAnchor: [8, 8],
    html: `<div style="width:14px;height:14px;border-radius:3px;transform:rotate(45deg);background:#9A6700;border:2px solid #FFFFFF;box-shadow:0 1px 3px rgba(27,35,38,0.22);"></div>`,
  });
}

function createPopupElement(lines: { text: string; bold?: boolean; muted?: boolean }[]) {
  const wrapper = document.createElement('div');
  wrapper.className = 'space-y-0.5 text-xs text-[#1B2326]';
  for (const line of lines) {
    const row = document.createElement('div');
    if (line.bold) row.className = 'font-semibold text-[#1B2326]';
    if (line.muted) row.className = 'text-[11px] text-[#627075]';
    row.textContent = line.text;
    wrapper.appendChild(row);
  }
  return wrapper;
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
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const mapNode = document.createElement('div');
    mapNode.className = 'cg-map-surface h-[400px] w-full rounded-md';
    host.appendChild(mapNode);

    const centerLat = (shipment.origin.lat + shipment.destination.lat) / 2;
    const centerLon = (shipment.origin.lon + shipment.destination.lon) / 2;

    const map = L.map(mapNode, {
      center: [centerLat, centerLon],
      zoom: 7,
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
    // Initial view coordinates are reset when shipment.id changes below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const centerLat = (shipment.origin.lat + shipment.destination.lat) / 2;
    const centerLon = (shipment.origin.lon + shipment.destination.lon) / 2;
    map.setView([centerLat, centerLon], 7);
  }, [
    shipment.id,
    shipment.origin.lat,
    shipment.origin.lon,
    shipment.destination.lat,
    shipment.destination.lon,
  ]);

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    const color = RISK_COLORS[snapshot.riskLevel];

    L.polyline(shipment.route.coordinates, {
      color: '#3E667D',
      weight: 3,
      opacity: 0.5,
      dashArray: shipment.route.source === 'FALLBACK' ? '6 6' : undefined,
    }).addTo(group);

    if (trailCoordinates.length > 1) {
      L.polyline(trailCoordinates, {
        color,
        weight: 4,
        opacity: 0.92,
      }).addTo(group);
    }

    const originMarker = L.marker([shipment.origin.lat, shipment.origin.lon], {
      icon: createEndpointIcon('#3E667D', 'O'),
    });
    originMarker.bindPopup(
      createPopupElement([
        {
          text: `Origin: ${shipment.origin.name}, ${shipment.origin.state}`,
          bold: true,
        },
      ])
    );
    originMarker.addTo(group);

    const destMarker = L.marker(
      [shipment.destination.lat, shipment.destination.lon],
      {
        icon: createEndpointIcon('#1F5C66', 'D'),
      }
    );
    destMarker.bindPopup(
      createPopupElement([
        {
          text: `Destination: ${shipment.destination.name}, ${shipment.destination.state}`,
          bold: true,
        },
      ])
    );
    destMarker.addTo(group);

    for (const m of alternativeMarkets) {
      if (typeof m.lat !== 'number' || typeof m.lon !== 'number') continue;
      const marketMarker = L.marker([m.lat, m.lon], {
        icon: createMarketIcon(),
      });
      marketMarker.bindPopup(
        createPopupElement([
          { text: m.market, bold: true },
          { text: `Modal price: ₹${m.modalPricePerKg}/kg` },
          { text: `Arrival: ${m.arrivalDate} (${m.scope})`, muted: true },
        ])
      );
      marketMarker.addTo(group);
    }

    const truckMarker = L.marker([snapshot.position.lat, snapshot.position.lon], {
      icon: createTruckIcon(snapshot.riskLevel, snapshot.position.headingDeg),
    });
    truckMarker.bindPopup(
      createPopupElement([
        { text: `${shipment.id} (SIMULATED GPS)`, bold: true },
        {
          text: `Temp: ${snapshot.latestTemp?.toFixed(1) ?? 'N/A'}°C | QI: ${snapshot.qualityIndex.toFixed(1)}`,
        },
        {
          text: `${snapshot.position.distanceCoveredKm} km covered | ${snapshot.position.distanceRemainingKm} km left`,
          muted: true,
        },
      ])
    );
    truckMarker.addTo(group);
  }, [shipment, snapshot, trailCoordinates, alternativeMarkets]);

  return (
    <div
      ref={hostRef}
      className="h-[400px] w-full overflow-hidden rounded-md border border-[#DDE4E5] bg-[#EDF1F1]"
    />
  );
}
