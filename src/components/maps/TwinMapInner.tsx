'use client';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { MapContainer, Marker, Polyline, Popup, TileLayer } from 'react-leaflet';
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
  const centerLat = (shipment.origin.lat + shipment.destination.lat) / 2;
  const centerLon = (shipment.origin.lon + shipment.destination.lon) / 2;
  const color = RISK_COLORS[snapshot.riskLevel];

  return (
    <MapContainer
      key={shipment.id}
      center={[centerLat, centerLon]}
      zoom={7}
      className="cg-dark-map h-[340px] w-full rounded-xl bg-[#080D18]"
      scrollWheelZoom={true}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      {/* Planned road route */}
      <Polyline
        positions={shipment.route.coordinates}
        pathOptions={{
          color: '#4D9CFF',
          weight: 3,
          opacity: 0.45,
          dashArray: shipment.route.source === 'FALLBACK' ? '6 6' : undefined,
        }}
      />

      {/* Completed simulated trail */}
      {trailCoordinates.length > 1 && (
        <Polyline
          positions={trailCoordinates}
          pathOptions={{
            color,
            weight: 4,
            opacity: 0.95,
          }}
        />
      )}

      {/* Origin & Destination */}
      <Marker
        position={[shipment.origin.lat, shipment.origin.lon]}
        icon={createEndpointIcon('#4D9CFF', 'O')}
      >
        <Popup>
          <div className="text-xs text-[#080D18]">
            <strong>Origin:</strong> {shipment.origin.name}, {shipment.origin.state}
          </div>
        </Popup>
      </Marker>

      <Marker
        position={[shipment.destination.lat, shipment.destination.lon]}
        icon={createEndpointIcon('#28D7C0', 'D')}
      >
        <Popup>
          <div className="text-xs text-[#080D18]">
            <strong>Destination:</strong> {shipment.destination.name},{' '}
            {shipment.destination.state}
          </div>
        </Popup>
      </Marker>

      {/* Top alternative mandi markets */}
      {alternativeMarkets
        .filter((m) => typeof m.lat === 'number' && typeof m.lon === 'number')
        .map((m) => (
          <Marker
            key={`${m.market}-${m.district}`}
            position={[m.lat!, m.lon!]}
            icon={createMarketIcon()}
          >
            <Popup>
              <div className="space-y-0.5 text-xs text-[#080D18]">
                <div className="font-bold">{m.market}</div>
                <div>
                  Modal: <strong>₹{m.modalPricePerKg}/kg</strong>
                </div>
                <div className="text-[10px] text-slate-600">
                  Arrival: {m.arrivalDate} ({m.scope})
                </div>
              </div>
            </Popup>
          </Marker>
        ))}

      {/* Moving simulated truck */}
      <Marker
        position={[snapshot.position.lat, snapshot.position.lon]}
        icon={createTruckIcon(snapshot.riskLevel, snapshot.position.headingDeg)}
      >
        <Popup>
          <div className="space-y-1 text-xs text-[#080D18]">
            <div className="font-bold">{shipment.id} (SIMULATED GPS)</div>
            <div>
              Temp: {snapshot.latestTemp?.toFixed(1) ?? 'N/A'}°C • QI:{' '}
              {snapshot.qualityIndex.toFixed(1)}
            </div>
            <div>
              {snapshot.position.distanceCoveredKm} km covered •{' '}
              {snapshot.position.distanceRemainingKm} km left
            </div>
          </div>
        </Popup>
      </Marker>
    </MapContainer>
  );
}
